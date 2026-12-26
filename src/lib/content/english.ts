import type { DisplayBlock, Page, Run, SearchEntry } from "./types.ts";

type Cube = Extract<DisplayBlock, { type: "figure" | "gallery" }>;

/** A block that points at a cube of the Vietnamese page, so the cube data is stored once. */
export type EnglishBlock = Exclude<DisplayBlock, Cube> | { type: "ref"; id: string };

export interface EnglishPage {
    title: string;
    banner: string;
    blocks: EnglishBlock[];
    /** Card titles and algorithm labels by figure id, for the cubes that carry words. */
    figures?: Record<string, { title?: Run[]; algs?: string[] }>;
}

export interface EnglishData {
    pages: Record<string, EnglishPage>;
    /** Page and section entries of the translated pages. */
    search: SearchEntry[];
    /** Titles of the algorithm entries, which otherwise reuse the Vietnamese ones. */
    algTitles: Record<string, string>;
}

/** A page with its translation, which load as one file because they are read together. */
export interface PageBundle {
    page: Page;
    english?: EnglishPage;
}

function withTexts<T extends { id: string; title: Run[]; algs: { text: string }[] }>(
    figure: T,
    texts: EnglishPage["figures"],
): T {
    const text = texts?.[figure.id];

    if (!text) {
        return figure;
    }

    return {
        ...figure,
        ...(text.title ? { title: text.title } : {}),
        ...(text.algs ? { algs: figure.algs.map((alg, i) => ({ ...alg, text: text.algs?.[i] ?? alg.text })) } : {}),
    };
}

/** Puts the English words on the Vietnamese page, whose cubes are reused as they are. */
export function localizePage(vi: Page, en: EnglishPage): Page {
    const cubes = new Map<string, Cube>();

    for (const block of vi.blocks) {
        if (block.type === "figure" || block.type === "gallery") {
            cubes.set(block.id, block);
        }
    }

    const blocks = en.blocks.flatMap((block): DisplayBlock[] => {
        if (block.type !== "ref") {
            return [block];
        }

        const cube = cubes.get(block.id);

        if (!cube) {
            return [];
        }

        if (cube.type === "figure") {
            return [withTexts(cube, en.figures)];
        }

        return [{ ...cube, figures: cube.figures.map((figure) => withTexts(figure, en.figures)) }];
    });

    return {
        path: vi.path,
        title: en.title,
        banner: en.banner,
        ...(vi.color ? { color: vi.color } : {}),
        blocks,
    };
}
