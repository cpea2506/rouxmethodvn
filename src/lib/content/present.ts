import type { DisplayBlock, Page, Run, SubList } from "./types.ts";

interface OutlineItem {
    runs: Run[];
    children: SubList;
}

/** What the page draws, which is the stored blocks with neighbours of one look joined. */
export type Shown =
    | DisplayBlock
    | { type: "outline"; ordered: boolean; start?: number; items: (OutlineItem | { runs: Run[] })[] }
    | { type: "note"; lines: Run[][]; color?: string }
    | { type: "label"; runs: Run[] }
    | { type: "result"; runs: Run[]; color?: string }
    | { type: "moves"; lines: Run[][]; color?: string };

/** A number typed at the start of a line, such as `1.` or `a)`. */
export const MARKER = /^\s*((?:\d+[a-z]?|[a-z])[.)])\s+/;

/** Removes a leading pattern from the first run, dropping the run when nothing is left. */
export function withoutPrefix(runs: Run[], pattern: RegExp): Run[] {
    const [first, ...rest] = runs;

    if (!first) {
        return runs;
    }

    const text = first.text.replace(pattern, "");

    return text ? [{ ...first, text }, ...rest] : rest;
}

/** Keeps heading levels from skipping a step, so the page outline stays valid. */
function steadyHeadings(blocks: Shown[]): Shown[] {
    let previous = 1;

    return blocks.map((block) => {
        if (block.type !== "heading") {
            return block;
        }

        const level = Math.min(block.level, previous + 1) as 2 | 3 | 4;

        previous = level;

        return level === block.level ? block : { ...block, level };
    });
}

/** Joins neighbouring paragraphs that make one shape, such as the lines of a note. */
function shape(blocks: DisplayBlock[]): Shown[] {
    const shown: Shown[] = [];

    for (const block of blocks) {
        const last = shown.at(-1);

        if (block.type === "list" && block.children) {
            const { ordered, start, items, children } = block;

            shown.push({
                type: "outline",
                ordered,
                ...(start === undefined ? {} : { start }),
                items: items.map((runs, i) => ({
                    runs,
                    ...(children[i] ? { children: children[i] } : {}),
                })),
            });
        } else if (block.type !== "paragraph" || !block.look) {
            shown.push(block);
        } else {
            const { look, runs, color } = block;
            const own = color ? { color } : {};

            switch (look) {
                case "moves":
                case "note":
                    if (last?.type === look && last.color === color) {
                        last.lines.push(runs);
                    } else {
                        shown.push({ type: look, lines: [runs], ...own });
                    }

                    break;
                case "result":
                    shown.push({ type: look, runs, ...own });
                    break;
                default:
                    shown.push({ type: look, runs });
            }
        }
    }

    return shown;
}

const shown = new WeakMap<DisplayBlock[], Shown[]>();

/** Shapes a page once because the page and its outline both read the same blocks. */
export const present = ({ blocks }: Pick<Page, "blocks">): Shown[] => {
    let result = shown.get(blocks);

    if (!result) {
        result = steadyHeadings(shape(blocks));
        shown.set(blocks, result);
    }

    return result;
};

/** Lays every run of cubes out as a grid, so one alone looks like the cards of a catalogue. */
export function inGrids(blocks: Shown[]): Shown[] {
    const grouped: Shown[] = [];

    for (const block of blocks) {
        const last = grouped.at(-1);

        if (block.type !== "figure") {
            grouped.push(block);
        } else if (last?.type === "gallery" && !block.newGrid) {
            grouped[grouped.length - 1] = { ...last, figures: [...last.figures, block] };
        } else {
            grouped.push({ type: "gallery", id: `${block.id}-grid`, figures: [block] });
        }
    }

    return grouped;
}
