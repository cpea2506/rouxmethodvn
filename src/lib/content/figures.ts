import type { DisplayBlock, FigureData } from "./types.ts";

export const figuresIn = (blocks: DisplayBlock[]): FigureData[] =>
    blocks.flatMap((block) => (block.type === "figure" ? [block] : block.type === "gallery" ? block.figures : []));
