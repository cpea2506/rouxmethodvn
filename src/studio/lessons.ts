import type { CubeFields, ImageSize, Look, Mark, Run } from "../lib/content/types.ts";
import type { SettingName } from "../lib/content/settings.ts";
import type { Localized } from "../lib/types.ts";

/** Text in both languages. A missing one means nobody has written it yet, so the other shows. */
export interface Words {
    vi: Run[] | null;
    en: Run[] | null;
}

export interface LessonItem extends Words {
    children?: { ordered: boolean; items: Words[] };
}

export interface CubeBlock {
    type: "cube";
    id: string;
    fields: CubeFields;
    enTitle: string;
    /** English lines for algorithms that are written with words. */
    enAlgs: string[] | null;
    mark?: Mark;
}

export type LessonBlock =
    | ({ type: "heading"; level: 2 | 3 | 4; id: string } & Words)
    | ({ type: "paragraph"; look: Look | null; color?: string } & Words)
    | { type: "list"; ordered: boolean; start: number; items: LessonItem[] }
    | { type: "image"; file: string; alt: Localized<string>; size: ImageSize | null; mark?: Mark }
    | { type: "embed"; src: string; openUrl: string; mark?: Mark }
    /** Cubes side by side, or a single one. */
    | { type: "grid"; cubes: CubeBlock[] };

export interface Lesson {
    path: string;
    /** The saved copy this one started from, which tells what others changed since. */
    version: string;
    /** Name in the menu. */
    title: Localized<string>;
    /** Large heading of the page, empty when it is the same as the name. */
    banner: Localized<string>;
    /** Colour of the section, on a main item of the menu that does not have the usual one. */
    color?: string;
    blocks: LessonBlock[];
}

/** A lesson or another page of the site, with the copies that are kept of it. */
export interface PageLink<Path extends string = string> {
    path: Path;
    draft: string;
    /** The copy readers see, or null for a page that is not on the site yet. */
    published: string | null;
    /** Who saved the draft. */
    author: string;
}

export interface LessonLink extends PageLink {
    title: Localized<string>;
    color?: string;
    /** Another page of the site leads to this lesson, so it cannot be deleted. */
    isFixed: boolean;
}

export type SettingLink = PageLink<SettingName>;

/** A page beside the lessons, such as the home page. */
export interface Setting {
    path: SettingName;
    /** The saved copy this one started from. */
    version: string;
    content: Record<string, unknown>;
}

/** An editor saves drafts, and a publisher also puts them on the site. */
export const ROLES = ["editor", "publisher"] as const;
export type Role = (typeof ROLES)[number];

/** Most bytes of a picture, which has to fit in one row of the database. */
export const MAX_PICTURE = 1_900_000;

/** Returns the path of the lesson that holds this one, empty for a main item of the menu. */
export const parentOf = (path: string): string => path.split("/").slice(0, -1).join("/");

export interface Person {
    email: string;
    role: Role;
}

export interface Me extends Person {
    site: string;
}

export interface SaveResult<T = Omit<Lesson, "path" | "version">> {
    version: string;
    /** What was kept, when it is more than what was sent. */
    content?: T;
}

export type Failure =
    /** Somebody else changed the same place of this lesson. */
    | "changed"
    /** Somebody saved while a publisher was reading what to publish. */
    | "meanwhile"
    /** The menu or a lesson is no longer what the browser still shows. */
    | "outdated"
    | "busy"
    | "invalid"
    | "build"
    | "server"
    | "forbidden"
    | "unpublished"
    /** The lesson links to one that is not on the site. */
    | "linking"
    | "lastPublisher"
    | "offline"
    | "linked"
    | "fixed"
    | "parent"
    | "exists"
    | "picture"
    /** The address is not one a lesson can show. */
    | "embedAddress"
    | "embedSilent"
    /** The website does not let others show it. */
    | "embedClosed";

export class StudioError extends Error {
    constructor(
        readonly failure: Failure,
        detail = "",
    ) {
        super(detail);
    }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
    let response: Response;
    let body;

    try {
        // A sign-in that ran out answers with a page of its own, which is no use here.
        response = await fetch(url, { redirect: "error", ...init });
        body = await response.json();
    } catch {
        throw new StudioError("offline");
    }

    if (!response.ok) {
        throw new StudioError(body.failure, body.detail);
    }

    return body as T;
}

const send = <T>(url: string, body: unknown): Promise<T> =>
    request(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
    });

export const store = {
    me: () => request<Me>("/api/me"),
    menu: () => request<LessonLink[]>("/api/menu"),
    open: (path: string, version = "") =>
        request<Lesson>(`/api/lesson?${new URLSearchParams({ path, ...(version && { version }) })}`),
    /** Keeps a lesson. A forced one wins where somebody else changed the same place. */
    save: (lesson: Lesson, isForced = false) => send<SaveResult>("/api/save", { lesson, isForced }),
    publish: (path: string, version: string) => send<LessonLink[]>("/api/publish", { path, version }),
    /** Returns where a website is, if it lets a lesson show it. */
    findWebsite: async (address: string) => (await send<{ address: string }>("/api/embed", { address })).address,
    settings: () => request<SettingLink[]>("/api/settings"),
    openSetting: (path: string, version = "") =>
        request<Setting>(`/api/setting?${new URLSearchParams({ path, ...(version && { version }) })}`),
    saveSetting: (setting: Setting, isForced = false) =>
        send<SaveResult<Setting["content"]>>("/api/setting", { setting, isForced }),
    publishSetting: (path: string, version: string) => send<SettingLink[]>("/api/settings", { path, version }),
    people: () => request<Person[]>("/api/people"),
    setRole: (email: string, role: Role) => send<Person[]>("/api/people", { email, role }),
    reorder: (paths: string[]) => send<LessonLink[]>("/api/menu", { paths }),
    create: (title: Localized<string>, parent: string) => send<{ path: string }>("/api/create", { title, parent }),
    remove: (path: string, version: string) => send<LessonLink[]>("/api/remove", { path, version }),
    addPicture: (picture: File) =>
        request<{ file: string }>(`/api/picture?name=${encodeURIComponent(picture.name)}`, {
            method: "POST",
            headers: { "content-type": picture.type },
            body: picture,
        }),
    pictureUrl: (file: string) => `/media/${encodeURIComponent(file)}`,
};
