import { SETTING_NAMES, isSettingName, type SettingName } from "../../lib/content/settings.ts";
import { StudioError, type SettingLink, type SaveResult, type Setting } from "../lessons.ts";
import { PAGES, SETTINGS, isWrong, leavesOf, pagesIn, tidiedAll } from "../settings.ts";
import { Drafts, type Database } from "./drafts.ts";
import { merged } from "../shared/merge.ts";

type Content = Record<string, unknown>;

function known(path: string): SettingName {
    if (!isSettingName(path)) {
        throw new StudioError("outdated");
    }

    return path;
}

/** Returns a page that is fit to keep, or throws what is wrong with it. */
export function checkedSetting(path: string, content: Content): Content {
    const fields = SETTINGS[known(path)];
    const kept = tidiedAll(fields, content);
    const wrong = leavesOf(fields, kept).find(({ field, value }) => isWrong(field, value));

    if (wrong) {
        throw new StudioError("invalid", `${path}: ${wrong.place}`);
    }

    return kept;
}

/** Keeps the pages beside the lessons, whose texts and links all come from here. */
export class SettingPages extends Drafts<Content> {
    protected readonly table = "settings";
    protected readonly merge = merged<Content>;
    protected readonly check = checkedSetting;

    async links(): Promise<SettingLink[]> {
        const found = await this.rows<SettingLink>(
            `SELECT s.path, CAST(s.draft AS TEXT) AS draft, CAST(s.published AS TEXT) AS published, r.author
       FROM settings s JOIN revisions r ON r.id = s.draft`,
        );

        return SETTING_NAMES.flatMap((name) => found.filter(({ path }) => path === name));
    }

    async open(path: string, version?: string): Promise<Setting> {
        return { path: known(path), ...(await this.read(path, version)) };
    }

    save = ({ path, version, content }: Setting, author: string, isForced: boolean): Promise<SaveResult<Content>> =>
        this.keep({ path, version, mine: content, author, isForced });

    async publish(path: string, version: string): Promise<void> {
        const { content } = await this.open(path, version);
        const lessons = await this.rows<{ path: string }>("SELECT path FROM lessons WHERE published IS NOT NULL");
        const pages = new Set([...PAGES, ...lessons.map((each) => each.path)]);
        const missing = pagesIn(known(path), content).filter((each) => !pages.has(each));

        if (missing.length) {
            throw new StudioError("linking", missing.join(", "));
        }

        await this.release(path, version);
    }
}

/** Lists the lessons that these pages lead to, in their drafts as well as on the site. */
export async function neededLessons(db: Database): Promise<Set<string>> {
    const { results } = await db
        .prepare("SELECT s.path, r.content FROM settings s JOIN revisions r ON r.id IN (s.draft, s.published)")
        .all<{ path: string; content: string }>();

    return new Set(results.flatMap(({ path, content }) => pagesIn(known(path), JSON.parse(content))));
}
