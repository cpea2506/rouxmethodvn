// Keeps the lessons in a database, as the web version and the one on this computer both do.
import type { Localized } from "../../lib/types.ts";
import {
    StudioError,
    parentOf,
    type Lesson,
    type LessonLink,
    type Person,
    type Role,
    type SaveResult,
} from "../lessons.ts";
import { Drafts, type Database } from "./drafts.ts";
import { joinedText, mergedLesson, stable } from "../shared/merge.ts";
import type { Stored } from "../shared/pages.ts";
import { checked, linksTo, newPath, picturesIn, websitesIn } from "./rules.ts";
import { neededLessons } from "./settings.ts";

const contentOf = ({ title, banner, color, blocks }: Stored): Stored => ({
    title,
    banner,
    ...(color ? { color } : {}),
    blocks: blocks.map(joinedText),
});

export class Lessons extends Drafts<Stored> {
    protected readonly table = "lessons";
    protected readonly merge = mergedLesson;

    constructor(
        db: Database,
        /** Hosts of this site, which a lesson must not show inside itself. */
        private readonly own: string[] = [],
    ) {
        super(db);
    }

    async menu(): Promise<LessonLink[]> {
        const rows = await this.rows<{
            path: string;
            draft: number;
            published: number | null;
            author: string;
            vi: string;
            en: string;
            color: string | null;
        }>(
            `SELECT l.path, l.draft, l.published, r.author,
         json_extract(r.content, '$.title.vi') AS vi, json_extract(r.content, '$.title.en') AS en,
         json_extract(r.content, '$.color') AS color
       FROM lessons l JOIN revisions r ON r.id = l.draft ORDER BY l.position`,
        );

        const needed = await neededLessons(this.db);

        return rows.map(({ path, draft, published, author, vi, en, color }) => ({
            path,
            title: { vi: vi || path, en: en || vi || path },
            ...(color ? { color } : {}),
            isFixed: needed.has(path),
            draft: String(draft),
            published: published === null ? null : String(published),
            author,
        }));
    }

    async open(path: string, version?: string): Promise<Lesson> {
        const { content, ...found } = await this.read(path, version);

        return { path, ...found, ...content };
    }

    private async checkPictures({ blocks }: Stored): Promise<void> {
        const files = picturesIn(blocks);

        const [missing] = await this.rows<{ file: string }>(
            "SELECT value AS file FROM json_each(?) WHERE value NOT IN (SELECT file FROM pictures)",
            JSON.stringify(files),
        );

        if (missing) {
            throw new StudioError("invalid", `picture ${missing.file}`);
        }
    }

    /** Turns away pages of this site, which could reach out of their frame into the lesson. */
    private checkWebsites({ blocks }: Stored): void {
        if (websitesIn(blocks).some((src) => this.own.includes(new URL(src).host))) {
            throw new StudioError("embedAddress");
        }
    }

    protected async check(path: string, lesson: Stored): Promise<Stored> {
        const kept = checked(path, lesson);

        await this.checkPictures(kept);
        this.checkWebsites(kept);

        return kept;
    }

    async save(lesson: Lesson, author: string, isForced: boolean): Promise<SaveResult> {
        const { path, version } = lesson;
        let mine: Stored;

        try {
            mine = contentOf(lesson);
        } catch {
            throw new StudioError("invalid", "blocks");
        }

        return this.keep({ path, version, mine, author, isForced });
    }

    async reorder(paths: string[]): Promise<void> {
        const known = (await this.menu()).map(({ path }) => path);

        if (stable([...paths].sort()) !== stable(known.sort())) {
            throw new StudioError("outdated");
        }

        await this.db
            .prepare(`UPDATE lessons SET position = (SELECT key FROM json_each(?) WHERE value = lessons.path)`)
            .bind(JSON.stringify(paths))
            .all();
    }

    async create(title: Localized<string>, parent: string, author: string): Promise<string> {
        const menu = await this.rows<{ path: string; position: number }>(
            "SELECT path, position FROM lessons ORDER BY position",
        );

        const paths = menu.map((each) => each.path);
        const path = newPath(title, parent, paths);

        const lesson = checked(path, {
            title: { vi: title.vi, en: title.en.trim() || title.vi },
            banner: { vi: "", en: "" },
            blocks: [],
        });

        // Deleted lessons leave gaps, so places are counted from the last one and not from the length.
        const last = menu.findLast((each) => !parent || each.path === parent || each.path.startsWith(`${parent}/`));
        const at = (last?.position ?? -1) + 1;

        const added = await this.db.batch<{ path: string }>([
            this.db.prepare("UPDATE lessons SET position = position + 1 WHERE position >= ?").bind(at),
            this.db
                .prepare("INSERT INTO revisions (path, author, content) VALUES (?, ?, ?)")
                .bind(path, author, JSON.stringify(lesson)),
            this.db
                .prepare(
                    `INSERT INTO lessons (path, position, draft)
           SELECT path, ?, max(id) FROM revisions WHERE path = ? GROUP BY path
           ON CONFLICT DO NOTHING RETURNING path`,
                )
                .bind(at, path),
        ]);

        // Somebody else made the same lesson since the menu was read.
        if (!added.at(-1)?.results.length) {
            throw new StudioError("exists");
        }

        return path;
    }

    /** Takes a lesson off the menu, while its revisions stay in the database. */
    async remove(path: string, version: string): Promise<void> {
        const rows = await this.rows<{ path: string; content: string }>(
            `SELECT l.path, r.content FROM lessons l
       JOIN revisions r ON r.id IN (l.draft, l.published)`,
        );

        if ((await neededLessons(this.db)).has(path)) {
            throw new StudioError("fixed");
        }

        if (rows.some((row) => row.path.startsWith(`${path}/`))) {
            throw new StudioError("parent");
        }

        const linking = rows
            .filter((row) => row.path !== path && linksTo((JSON.parse(row.content) as Stored).blocks, path))
            .map((row) => row.path);

        if (linking.length) {
            throw new StudioError("linked", [...new Set(linking)].join(", "));
        }

        const gone = await this.rows(
            "DELETE FROM lessons WHERE path = ? AND draft = ? RETURNING path",
            path,
            Number(version),
        );

        if (!gone.length) {
            throw new StudioError("outdated");
        }
    }

    async publish(path: string, version: string): Promise<void> {
        const unpublished = (await this.menu()).filter((each) => !each.published && each.path !== path);

        if (unpublished.some((each) => each.path === parentOf(path))) {
            throw new StudioError("unpublished");
        }

        const { blocks } = await this.open(path, version);
        const missing = unpublished.filter((each) => linksTo(blocks, each.path));

        if (missing.length) {
            throw new StudioError("linking", missing.map((each) => each.path).join(", "));
        }

        await this.release(path, version);
    }

    async addPicture(file: string, type: string, bytes: ArrayBuffer, author: string): Promise<void> {
        await this.db
            .prepare("INSERT OR IGNORE INTO pictures (file, type, author, bytes) VALUES (?, ?, ?, ?)")
            .bind(file, type, author, bytes)
            .all();
    }

    async picture(file: string): Promise<{ type: string; bytes: Uint8Array<ArrayBuffer> } | null> {
        const found = await this.db
            .prepare("SELECT type, bytes FROM pictures WHERE file = ?")
            .bind(file)
            .first<{ type: string; bytes: ArrayLike<number> }>();

        // D1 returns the bytes as a list of numbers.
        return found && { type: found.type, bytes: Uint8Array.from(found.bytes) };
    }

    async roleOf(email: string): Promise<Role> {
        const [person] = await this.rows<{ role: Role }>("SELECT role FROM people WHERE email = ?", email);

        return person?.role ?? "editor";
    }

    people = (): Promise<Person[]> => this.rows<Person>("SELECT email, role FROM people ORDER BY email");

    /** Changes what a person may do, as long as somebody is left who can publish. */
    async setRole(email: string, role: Role): Promise<void> {
        // Asked in the same step as the change, or two publishers could step down at once.
        const done = await this.rows(
            `INSERT INTO people (email, role)
       SELECT ?1, ?2 WHERE ?2 = 'publisher'
         OR EXISTS (SELECT 1 FROM people WHERE role = 'publisher' AND email <> ?1)
       ON CONFLICT (email) DO UPDATE SET role = excluded.role RETURNING email`,
            email,
            role,
        );

        if (!done.length) {
            throw new StudioError("lastPublisher");
        }
    }
}
