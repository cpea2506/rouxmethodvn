// What a lesson has to be before it is kept, since it comes from a browser and every reader sees it.
import { isCubeFields } from "../../lib/content/case.ts";
import { isPlayer } from "../../lib/content/embeds.ts";
import { plain } from "../../lib/content/runs.ts";
import { IMAGE_SIZES, LOOKS, type Run } from "../../lib/content/types.ts";
import type { Localized } from "../../lib/types.ts";
import { targetOf } from "../../lib/links.ts";
import { slug } from "../../lib/text.ts";
import { StudioError, type LessonBlock, type Words } from "../lessons.ts";
import { PAGES } from "../settings.ts";
import { isColor, isEmbed, isId, isPictureFile, isRun, isWebAddress } from "../safe.ts";
import { joinedText } from "../shared/merge.ts";
import { bundleOf, type Stored } from "../shared/pages.ts";

const MAX_DEPTH = 3;
/** Most bytes of a lesson that is kept, well under what one row of the database can hold. */
const MAX_CONTENT = 1_500_000;

/** Addresses a lesson cannot have, because something else is there or is kept under that name. */
const RESERVED = new Set([...PAGES, "studio", "home", "site"]);

/** File names that Windows keeps for devices, which cannot be built there. */
const DEVICES = /^(con|prn|aux|nul|com\d|lpt\d)$/;

const wordsIn = (blocks: LessonBlock[]): Words[] =>
    blocks.flatMap((block): Words[] => {
        if (block.type === "list") {
            return block.items.flatMap((item) => [item, ...(item.children?.items ?? [])]);
        }

        return block.type === "heading" || block.type === "paragraph" ? [block] : [];
    });

const runsIn = (blocks: LessonBlock[]): Run[] =>
    wordsIn(blocks).flatMap(({ vi, en }) => [...(vi ?? []), ...(en ?? [])]);

export const picturesIn = (blocks: LessonBlock[]): string[] => [
    ...new Set(blocks.flatMap((block) => (block.type === "image" ? [block.file] : []))),
];

/** Returns the websites a lesson shows, without the videos. */
export const websitesIn = (blocks: LessonBlock[]): string[] =>
    blocks.flatMap((block) => (block.type === "embed" && !isPlayer(block.src) ? [block.src] : []));

const isOneOf = (value: unknown, known: readonly unknown[]): boolean => value === null || known.includes(value);

function isSafe(block: LessonBlock): boolean {
    switch (block.type) {
        case "heading":
            return [2, 3, 4].includes(block.level) && isId(block.id);
        case "paragraph":
            return isOneOf(block.look, LOOKS) && (!block.color || isColor(block.color));
        case "list":
            return true;
        case "image":
            return isPictureFile(block.file) && isOneOf(block.size, IMAGE_SIZES);
        case "embed":
            return isEmbed(block.src) && (!block.openUrl || isWebAddress(block.openUrl));
        case "grid":
            return block.cubes.every(({ id, fields }) => isId(id) && isCubeFields(fields));
        default:
            return false;
    }
}

/** Returns what a page must not hold, as a text that tells the writer where it is. */
function unsafePart(blocks: LessonBlock[]): string | undefined {
    const block = blocks.find((each) => !isSafe(each));

    if (block) {
        return JSON.stringify(block).slice(0, 200);
    }

    const run = runsIn(blocks).find((each) => !isRun(each));

    return run && JSON.stringify(run).slice(0, 200);
}

/** Returns the name, or the name with the first number that makes it a new one. */
function unique(name: string, isTaken: (name: string) => boolean): string {
    let result = name;

    for (let n = 2; isTaken(result); n += 1) {
        result = `${name}-${n}`;
    }

    return result;
}

/** Gives headings and cubes ids of their own, which two people adding some at once share. */
function withIds(blocks: LessonBlock[]): LessonBlock[] {
    // Links to the headings that are there already must not end at a new one.
    const taken = new Set(
        blocks.flatMap((block) => {
            if (block.type === "grid") {
                return block.cubes.map(({ id }) => id);
            }

            return block.type === "heading" ? [block.id] : [];
        }),
    );

    const used = new Set<string>();

    const own = (id: string, name = id || "cube"): string => {
        const isFree = id && !used.has(id);
        const result = isFree ? id : unique(name, (each) => taken.has(each) || used.has(each));

        used.add(result);

        return result;
    };

    return blocks.map((block) => {
        if (block.type === "heading") {
            const name = slug(plain(block.vi ?? block.en ?? [])) || "section";

            return { ...block, id: own(block.id, name) };
        }

        return block.type === "grid"
            ? {
                  ...block,
                  cubes: block.cubes.map((cube) => ({ ...cube, id: own(cube.id) })),
              }
            : block;
    });
}

/** Returns a lesson that is fit to keep, or throws what is wrong with it. */
export function checked(path: string, { title, banner, color, blocks }: Stored): Stored {
    try {
        const unsafe = unsafePart(blocks);

        if (unsafe) {
            throw new Error(unsafe);
        }

        if (color && !isColor(color)) {
            throw new Error("color");
        }

        const lesson: Stored = {
            title: { vi: title.vi.trim(), en: title.en.trim() },
            banner: { vi: banner.vi.trim(), en: banner.en.trim() },
            ...(color ? { color } : {}),
            blocks: withIds(blocks).map(joinedText),
        };

        // Draws the page as the site will, so a cube that cannot be drawn stops here.
        bundleOf(path, lesson);

        if (new TextEncoder().encode(JSON.stringify(lesson)).length > MAX_CONTENT) {
            throw new Error("size");
        }

        return lesson;
    } catch (error) {
        throw new StudioError("invalid", error instanceof Error ? error.message : String(error));
    }
}

/** Works out the address of a new lesson, which comes last under its parent. */
export function newPath(title: Localized<string>, parent: string, menu: string[]): string {
    const name = slug(title.vi);

    if (!name) {
        throw new StudioError("invalid", "title");
    }

    if (parent && !menu.includes(parent)) {
        throw new StudioError("outdated");
    }

    const path = parent ? `${parent}/${name}` : name;

    if (path.split("/").length > MAX_DEPTH) {
        throw new StudioError("invalid", "depth");
    }

    if (menu.includes(path) || RESERVED.has(path) || DEVICES.test(name)) {
        throw new StudioError("exists");
    }

    return path;
}

export const linksTo = (blocks: LessonBlock[], path: string): boolean =>
    runsIn(blocks).some(({ href }) => targetOf(href ?? "")?.path === path);
