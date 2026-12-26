// Holds the published lessons on this computer, which the site is built from.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { bundleOf, type Stored } from "../../src/studio/shared/pages.ts";
import { SETTING_NAMES, type SettingName, type Settings } from "../../src/lib/content/settings.ts";
import type { PageBundle } from "../../src/lib/content/english.ts";

const FOLDER = new URL("../../content/published/", import.meta.url);
const LESSONS = new URL("lessons.json", FOLDER);
const SETTINGS = new URL("settings.json", FOLDER);

export const PUBLISHED_MEDIA = "content/published/media";

export interface Picture {
    file: string;
    bytes: Uint8Array;
}

export interface PublishedLesson {
    path: string;
    revision: number;
    /** When the revision was saved, as `2026-12-24 08:15:00`. */
    created: string;
    content: Stored;
}

/** A page beside the lessons, such as the home page. */
export interface PublishedSetting {
    path: SettingName;
    revision: number;
    content: unknown;
}

export interface Published {
    /** In menu order. */
    lessons: PublishedLesson[];
    settings: PublishedSetting[];
}

export function readPublished(): Published {
    if (!existsSync(LESSONS) || !existsSync(SETTINGS)) {
        throw new Error(
            "There are no lessons yet. Run `bun run pull`, or `bun run sample` without a Cloudflare account",
        );
    }

    return {
        lessons: JSON.parse(readFileSync(LESSONS, "utf8")) as PublishedLesson[],
        settings: JSON.parse(readFileSync(SETTINGS, "utf8")) as PublishedSetting[],
    };
}

/** Returns the pages beside the lessons by name, since the site cannot do without any of them. */
export function settingsOf(settings: PublishedSetting[]): Settings {
    const found = new Map(settings.map(({ path, content }) => [path, content]));
    const missing = SETTING_NAMES.filter((name) => !found.has(name));

    if (missing.length) {
        throw new Error(`Not published yet: ${missing.join(", ")}`);
    }

    return Object.fromEntries(found) as unknown as Settings;
}

/** Tells which copy of each page the site is built from. */
export const revisionsOf = ({ lessons, settings }: Published): Record<string, number> =>
    Object.fromEntries([...lessons, ...settings].map(({ path, revision }) => [path, revision]));

export const publishedPictures = (): Picture[] =>
    readdirSync(new URL("media/", FOLDER)).map((file) => ({
        file,
        bytes: readFileSync(new URL(`media/${file}`, FOLDER)),
    }));

export const publishedBundles = (lessons: PublishedLesson[]): PageBundle[] =>
    lessons.map(({ path, content }) => bundleOf(path, content));

export function writePublished({ lessons, settings, pictures }: Published & { pictures: Picture[] }): void {
    rmSync(FOLDER, { recursive: true, force: true });
    mkdirSync(new URL("media/", FOLDER), { recursive: true });

    for (const { file, bytes } of pictures) {
        writeFileSync(new URL(`media/${file}`, FOLDER), bytes);
    }

    writeFileSync(LESSONS, JSON.stringify(lessons));
    writeFileSync(SETTINGS, JSON.stringify(settings));
}
