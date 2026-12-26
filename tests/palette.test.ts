import { describe, expect, test } from "bun:test";
import { HUES, hueOf, isReadable, shade } from "../src/lib/content/palette.ts";
import { isColor } from "../src/studio/safe.ts";

/** Text and ground of the light and the dark theme. */
const THEMES = [
    { ink: "#1d1d1f", ground: "#ffffff" },
    { ink: "#f5f5f7", ground: "#000000" },
];

const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

const luminance = (rgb: number[]) =>
    rgb
        .map((each) => each / 255)
        .map((each) => (each <= 0.04045 ? each / 12.92 : ((each + 0.055) / 1.055) ** 2.4))
        .reduce((sum, each, i) => sum + each * [0.2126, 0.7152, 0.0722][i]!, 0);

function contrast(hue: string, { ink, ground }: (typeof THEMES)[number]): number {
    const text = channels(hue).map((each, i) => each * 0.55 + channels(ink)[i]! * 0.45);
    const [light, dark] = [luminance(text), luminance(channels(ground))].sort((a, b) => b - a) as [number, number];

    return (light + 0.05) / (dark + 0.05);
}

describe("colours", () => {
    test.each(Object.entries(HUES))("%s is readable in both themes", (_name, hue) => {
        expect(isReadable(hue)).toBe(true);
        expect(Math.min(...THEMES.map((theme) => contrast(hue, theme)))).toBeGreaterThan(4.5);
    });

    test("a colour from before hues had names follows its hue", () => {
        expect(hueOf("#FF0000")).toBe("red");
        expect(shade("#ff0000")).toBe(shade("red"));
    });

    test("a colour nobody can read is not drawn or offered", () => {
        expect([shade("#000000"), shade("#ffffff"), shade("nonsense"), shade("")]).toEqual([
            undefined,
            undefined,
            undefined,
            undefined,
        ]);
        expect(isReadable("#ffee00")).toBe(false);
    });

    test("only hues and hex colours are kept", () => {
        expect(["red", "#12ab34"].every(isColor)).toBe(true);
        expect(["toString", "url(x)", "red;", 3].some(isColor)).toBe(false);
    });
});
