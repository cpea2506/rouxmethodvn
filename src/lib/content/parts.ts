// Splits a lesson into parts, since drawing hundreds of cubes at once freezes a phone for seconds.
import type { Shown } from "./present.ts";

/** Cubes and lines of text that fill more than the first screen, and those added in each step. */
const FIRST = 14;
const STEP = 8;

const weightOf = (block: Shown): number => (block.type === "gallery" ? block.figures.length : 1);

/** Returns how many blocks to show after the ones that are there already. */
export function nextEnd(blocks: readonly Shown[], from = 0): number {
    let weight = from ? STEP : FIRST;
    let end = from;

    while (end < blocks.length && weight > 0) {
        weight -= weightOf(blocks[end++]!);
    }

    return end;
}
