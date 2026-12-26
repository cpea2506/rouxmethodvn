/** Hues by name. Lessons keep the name, so another shade here reaches all of them. */
export const HUES = {
    red: "#ff0000",
    orange: "#e07b00",
    green: "#44bf0f",
    blue: "#2f6fdc",
    purple: "#cb6ce6",
    grey: "#8a8a8a",
    crimson: "#b3123f",
    coral: "#ff6f59",
    amber: "#c99700",
    olive: "#7a7d1e",
    lime: "#7fae00",
    teal: "#0f9d8a",
    sky: "#1ba0d8",
    indigo: "#5560e0",
    magenta: "#c2259c",
    pink: "#ee5c93",
    brown: "#9a6a3a",
    slate: "#5b7083",
} as const;

export type Hue = keyof typeof HUES;

/** The hues the lessons began with, offered before the others. */
export const RECOMMENDED: readonly Hue[] = ["red", "orange", "green", "blue", "purple", "grey"];

/** Colours from before hues had names, which would otherwise miss a change of shade. */
const FORMER: Record<string, Hue> = {
    "#ff0000": "red",
    "#e07b00": "orange",
    "#44bf0f": "green",
    "#2f6fdc": "blue",
    "#cb6ce6": "purple",
    "#8a8a8a": "grey",
};

/** Google Sites paints its own blue on headings of lists, which is not a choice of the author. */
const SITE_BLUE = "#0b5394";

/** Share of white a colour can hold and still be told apart from the text in both themes. */
const LIGHTNESS = { min: 0.22, max: 0.88 };
/** Lightest colour offered for new text, since a lighter one is hard to read on white. */
const MAX_NEW_LIGHTNESS = 0.75;

const isHue = (color: string): color is Hue => Object.hasOwn(HUES, color);

export const hueOf = (color: string): Hue | undefined => (isHue(color) ? color : FORMER[color.toLowerCase()]);

function lightnessOf(color: string): number | undefined {
    const hex = /^#([0-9a-f]{6})$/i.exec(color)?.[1];

    if (!hex) {
        return undefined;
    }

    const value = parseInt(hex, 16);

    return (0.299 * (value >> 16) + 0.587 * ((value >> 8) & 255) + 0.114 * (value & 255)) / 255;
}

export function isReadable(color: string): boolean {
    const lightness = lightnessOf(color) ?? 0;

    return lightness >= LIGHTNESS.min && lightness <= MAX_NEW_LIGHTNESS;
}

/** Returns the colour as it is drawn, pulled towards the text colour so both themes can show it. */
export function shade(color: string | null | undefined): string | undefined {
    const hue = color ? hueOf(color) : undefined;
    const value = hue ? HUES[hue] : color?.toLowerCase();
    const lightness = value ? lightnessOf(value) : undefined;

    // Near-black and near-white from the first site would vanish in one of the themes.
    if (lightness === undefined || value === SITE_BLUE || lightness < LIGHTNESS.min || lightness > LIGHTNESS.max) {
        return undefined;
    }

    return `color-mix(in srgb, ${value} 55%, var(--ink))`;
}

/** Returns the style of a box in a colour of its own, whose line and ground share the hue. */
export function boxStyle(color: string | null | undefined): string | undefined {
    const tone = shade(color);

    return tone && `--tone: ${tone}; --tint: color-mix(in srgb, ${tone} 12%, var(--bg))`;
}
