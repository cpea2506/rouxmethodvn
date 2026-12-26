// Saves what several people change at once, for lessons and for the pages beside them.
import { StudioError, type SaveResult } from "../lessons.ts";
import { stable, type Merged } from "../shared/merge.ts";

/** The part of a Cloudflare D1 database that is used here. */
export interface Statement {
    bind(...values: unknown[]): Statement;
    all<T>(): Promise<{ results: T[] }>;
    first<T>(): Promise<T | null>;
}

export interface Database {
    prepare(sql: string): Statement;
    /** Runs all of the statements or none of them. */
    batch<T>(statements: Statement[]): Promise<{ results: T[] }[]>;
}

/** How often a save starts again when others keep saving the same page first. */
const MAX_TRIES = 5;

interface Row {
    id: number;
    content: string;
}

interface Change<T> {
    path: string;
    /** The copy the change started from. */
    version: string;
    mine: T;
    author: string;
    /** Lets the change win where somebody else changed the same place. */
    isForced: boolean;
}

export abstract class Drafts<T> {
    /** The table whose rows point at the draft and the published copy of each page. */
    protected abstract readonly table: "lessons" | "settings";

    constructor(protected readonly db: Database) {}

    protected abstract merge(base: T, mine: T, theirs: T): Merged<T>;
    /** Returns the content as it is kept, or throws what is wrong with it. */
    protected abstract check(path: string, content: T): Promise<T> | T;

    protected async rows<Found>(sql: string, ...values: unknown[]): Promise<Found[]> {
        return (
            await this.db
                .prepare(sql)
                .bind(...values)
                .all<Found>()
        ).results;
    }

    private async copy(path: string, version?: string): Promise<{ id: number; content: T }> {
        const statement = version
            ? this.db.prepare("SELECT id, content FROM revisions WHERE path = ? AND id = ?").bind(path, Number(version))
            : this.db
                  .prepare(
                      `SELECT r.id, r.content FROM ${this.table} l JOIN revisions r ON r.id = l.draft WHERE l.path = ?`,
                  )
                  .bind(path);

        const row = await statement.first<Row>();

        if (!row) {
            throw new StudioError("outdated");
        }

        return { id: row.id, content: JSON.parse(row.content) as T };
    }

    /** Reads the draft, or another saved copy. */
    protected async read(path: string, version?: string): Promise<{ version: string; content: T }> {
        const { id, content } = await this.copy(path, version);

        return { version: String(id), content };
    }

    /** Keeps a change, joined with what others saved since the page was opened. */
    protected async keep({ path, version, mine, author, isForced }: Change<T>): Promise<SaveResult<T>> {
        for (let i = 0; i < MAX_TRIES; i += 1) {
            const now = await this.copy(path);
            let next = mine;

            if (String(now.id) !== version) {
                const base = await this.copy(path, version);
                const { value, clashes } = this.merge(base.content, mine, now.content);

                if (clashes && !isForced) {
                    throw new StudioError("changed");
                }

                next = value;
            }

            const kept = await this.check(path, next);

            // Sent back only when it is not what the browser sent, such as after a merge.
            const resultOf = (id: number): SaveResult<T> => ({
                version: String(id),
                ...(stable(kept) === stable(mine) ? {} : { content: kept }),
            });

            if (stable(kept) === stable(now.content)) {
                return resultOf(now.id);
            }

            const [added] = await this.db.batch<{ id: number }>([
                this.db
                    .prepare(
                        `INSERT INTO revisions (path, author, content)
             SELECT path, ?, ? FROM ${this.table} WHERE path = ? AND draft = ? RETURNING id`,
                    )
                    .bind(author, JSON.stringify(kept), path, now.id),
                this.db
                    .prepare(
                        `UPDATE ${this.table}
             SET draft = (SELECT max(id) FROM revisions WHERE path = ${this.table}.path)
             WHERE path = ? AND draft = ?`,
                    )
                    .bind(path, now.id),
            ]);

            const id = added?.results[0]?.id;

            if (id) {
                return resultOf(id);
            }
        }

        throw new StudioError("busy");
    }

    /** Marks what was read as ready for the site, but not a change that came after it. */
    protected async release(path: string, version: string): Promise<void> {
        const done = await this.rows(
            `UPDATE ${this.table} SET published = draft WHERE path = ? AND draft = ? RETURNING path`,
            path,
            Number(version),
        );

        if (!done.length) {
            throw new StudioError("meanwhile");
        }
    }
}
