import type { CubeSize } from "../cube/model.ts";
import { STICKER_NAMES, slotOf } from "../cube/stickers.ts";
import { hueOf } from "./palette.ts";
import type { Arrow } from "./types.ts";

/** Reads `UFL>UFR:grey DF>DB:purple`, which names stickers by their places at the start. */
export const readArrows = (source: string, size: CubeSize = 3): Arrow[] =>
    source
        .split(/\s+/)
        .filter(Boolean)
        .map((text) => {
            const [, from = "", to = "", color = ""] = /^(\w+)>(\w+):(\w+)$/.exec(text) ?? [];
            const hue = hueOf(color);

            if (!hue || from === to) {
                throw new Error(`Unknown arrow "${text}"`);
            }

            return { from: slotOf(from, size), to: slotOf(to, size), hue };
        });

export const writeArrows = (arrows: readonly Arrow[], size: CubeSize = 3): string =>
    arrows.map(({ from, to, hue }) => `${STICKER_NAMES[size][from]}>${STICKER_NAMES[size][to]}:${hue}`).join(" ");
