import { buildFigure, cubeSpec } from "../../lib/content/case.ts";
import type { EnglishBlock, EnglishPage, PageBundle } from "../../lib/content/english.ts";
import { LOOKS, type DisplayBlock, type List, type Mark, type Run } from "../../lib/content/types.ts";
import type { Locale } from "../../lib/types.ts";
import type { CubeBlock, Lesson, LessonBlock, Words } from "../lessons.ts";

/** What is stored of a lesson. Its address and version are columns of their own. */
export type Stored = Omit<Lesson, "path" | "version">;

type Cube = Extract<DisplayBlock, { type: "figure" }>;

const textIn = (locale: Locale, { vi, en }: Words): Run[] => (locale === "vi" ? vi : en) ?? vi ?? en ?? [];

const markOf = ({ mark }: { mark?: Mark }) => (mark ? { mark } : {});

const cubeOf = ({ id, fields }: CubeBlock): Cube => ({ type: "figure", ...buildFigure(id, cubeSpec(fields)) });

function listOf(locale: Locale, block: Extract<LessonBlock, { type: "list" }>): List {
    const children = block.items.flatMap(({ children: inner }, i): [number, NonNullable<List["children"]>[number]][] =>
        inner ? [[i, { ordered: inner.ordered, items: inner.items.map((each) => textIn(locale, each)) }]] : [],
    );

    return {
        ordered: block.ordered,
        items: block.items.map((item) => textIn(locale, item)),
        ...(block.ordered && block.start !== 1 ? { start: block.start } : {}),
        ...(children.length ? { children: Object.fromEntries(children) } : {}),
    };
}

type Written = Exclude<DisplayBlock, Cube | { type: "gallery" }>;

function writtenOf(locale: Locale, block: Exclude<LessonBlock, { type: "grid" }>): Written {
    switch (block.type) {
        case "heading":
            return {
                type: "heading",
                level: block.level,
                id: block.id,
                runs: textIn(locale, block),
            };
        case "paragraph":
            return {
                type: "paragraph",
                runs: textIn(locale, block),
                // Copies from before a look was dropped still name it, and read as plain text.
                ...(LOOKS.some((look) => look === block.look) && block.look ? { look: block.look } : {}),
                ...(block.color ? { color: block.color } : {}),
            };
        case "list":
            return { type: "list", ...listOf(locale, block) };
        case "image":
            return {
                type: "image",
                file: block.file,
                ...(block.alt[locale] ? { alt: block.alt[locale] } : {}),
                ...(block.size ? { size: block.size } : {}),
                ...markOf(block),
            };
        case "embed":
            return {
                type: "embed",
                src: block.src,
                ...(block.openUrl ? { openUrl: block.openUrl } : {}),
                ...markOf(block),
            };
    }
}

/** Turns a stored lesson into the page the site shows, with the English words beside it. */
export function bundleOf(path: string, { title, banner, color, blocks }: Stored): PageBundle {
    const vi: DisplayBlock[] = [];
    const en: EnglishBlock[] = [];
    const figures: NonNullable<EnglishPage["figures"]> = {};

    for (const [at, block] of blocks.entries()) {
        if (block.type !== "grid") {
            vi.push(writtenOf("vi", block));
            en.push(writtenOf("en", block));
            continue;
        }

        for (const [i, cube] of block.cubes.entries()) {
            const isNewGrid = !i && blocks[at - 1]?.type === "grid";
            const words = cube.enTitle.trim();

            vi.push({ ...cubeOf(cube), ...(isNewGrid ? { newGrid: true } : {}), ...markOf(cube) });
            en.push({ type: "ref", id: cube.id });

            if (words || cube.enAlgs) {
                figures[cube.id] = {
                    ...(words ? { title: [{ text: words }] } : {}),
                    ...(cube.enAlgs ? { algs: cube.enAlgs } : {}),
                };
            }
        }
    }

    const name = title.vi.trim() || path;

    return {
        page: { path, title: name, banner: banner.vi.trim(), ...(color ? { color } : {}), blocks: vi },
        english: { title: title.en.trim() || name, banner: banner.en.trim(), blocks: en, figures },
    };
}
