// What a lesson may hold, asked of text that is pasted here and again of all that is kept.
import { isPlayer } from "../lib/content/embeds.ts";
import { HUES } from "../lib/content/palette.ts";

const matches =
    (pattern: RegExp) =>
    (value: unknown): value is string =>
        typeof value === "string" && pattern.test(value);

export const isWebAddress = matches(/^https:\/\/[^\s/]/);

/** Names inside a network, also with the dot at the end that hides what they are. */
const PRIVATE = /^(localhost|[\d.]+|\[.*\]|[^.]+|.*\.(local|internal|localhost)?)$/;

/** Accepts a video or a website, where a name before the host would only mislead. */
export function isEmbed(value: unknown): value is string {
    if (!isWebAddress(value) || !URL.canParse(value)) {
        return false;
    }

    const { username, hostname } = new URL(value);

    return isPlayer(value) || (!username && !PRIVATE.test(hostname));
}

/** Another website or a page of this one. A browser reads `//` and `/\` as another website. */
export const isLink = matches(/^(https?:\/\/[^\s/]|\/(?![/\\]))/);
export const isPictureFile = matches(/^[\w-][\w.-]*$/);
const isHex = matches(/^#[0-9a-f]{3,8}$/i);

export const isColor = (value: unknown): value is string =>
    isHex(value) || (typeof value === "string" && Object.hasOwn(HUES, value));
/** Empty for a heading that gets its id when it is kept. */
export const isId = matches(/^[\p{L}\p{N}_-]*$/u);

export const isFields = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

export const isRun = (value: unknown): boolean =>
    isFields(value) &&
    typeof value.text === "string" &&
    (!value.href || isLink(value.href)) &&
    (!value.color || isColor(value.color));
