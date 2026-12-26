// Checks what a review marks on the page of a changed lesson.
import { expect, test } from "bun:test";
import { sampleLessons } from "../scripts/content/sample.ts";
import type { Run } from "../src/lib/content/types.ts";
import { changesBetween } from "../src/studio/changes.ts";
import type { LessonBlock } from "../src/studio/lessons.ts";
import { markedBlocks, markedRuns } from "../src/studio/marks.ts";

const read = (runs: Run[]): string =>
    runs.map(({ text, mark }) => (mark ? `${mark === "added" ? "+" : "-"}[${text}]` : text)).join("");

const compare = (before: Run[], after: Run[]): string => read(markedRuns(before, after));

const line = (vi: string, en: string): LessonBlock => ({
    type: "paragraph",
    look: null,
    vi: [{ text: vi }],
    en: [{ text: en }],
});

const linesOf = (blocks: LessonBlock[]): string[] =>
    blocks.map((block) => (block.type === "paragraph" ? read(block.vi ?? []) : block.type));

test("marks only the words that differ", () => {
    expect(compare([{ text: "giải hai cạnh cuối" }], [{ text: "giải bốn cạnh cuối" }])).toBe(
        "giải -[hai ]+[bốn ]cạnh cuối",
    );
    expect(compare([{ text: "một hai" }], [{ text: "một" }])).toBe("một-[hai]");
    expect(compare([{ text: "một" }], [{ text: "một hai ba" }])).toBe("một +[hai ba]");
});

test("text cut into other pieces is the same text", () => {
    expect(compare([{ text: "một " }, { text: "hai" }], [{ text: "một hai" }])).toBe("một hai");
});

test("a word in another colour is marked", () => {
    expect(compare([{ text: "một hai" }], [{ text: "một " }, { text: "hai", color: "red" }])).toBe("một -[hai]+[hai]");
});

test("a line that is gone stays in its place", () => {
    const [a, b, c] = [line("a", "x"), line("b", "y"), line("c", "z")];

    expect(linesOf(markedBlocks("vi", [a, b, c], [a, c]))).toEqual(["a", "-[b]", "c"]);
    expect(linesOf(markedBlocks("vi", [a, b], [a, c, b]))).toEqual(["a", "+[c]", "b"]);
});

test("a change in the other language is listed instead", () => {
    const [before, after] = [[line("a", "x")], [line("a", "y")]];
    const names = { title: { vi: "t", en: "t" }, banner: { vi: "", en: "" } };

    expect(linesOf(markedBlocks("vi", before, after))).toEqual(["a"]);
    expect(changesBetween("vi", { ...names, blocks: before }, { ...names, blocks: after })).toEqual([
        { locale: "en", before: "x", after: "y" },
    ]);
    expect(changesBetween("en", { ...names, blocks: before }, { ...names, blocks: after })).toEqual([]);
});

const grid = sampleLessons.flatMap(({ content }) => content.blocks).find((block) => block.type === "grid")!;
const base = grid.cubes[0]!;

const [one, two] = [
    { ...base, id: "one" },
    { ...base, id: "two" },
];

const rowOf = (...cubes: (typeof base)[]): LessonBlock => ({ type: "grid", cubes });

const marksOf = (before: LessonBlock[], after: LessonBlock[]): string[] =>
    markedBlocks("vi", before, after).flatMap((block) => {
        switch (block.type) {
            case "grid":
                return block.cubes.map(({ id, mark }) => `${id} ${mark ?? "same"}`);
            case "image":
                return [`${block.file} ${block.mark ?? "same"}`];
            default:
                return [];
        }
    });

test("a changed cube is marked, and a removed one stays in its place", () => {
    expect(marksOf([rowOf(one, two)], [rowOf({ ...one, enTitle: "New" }, two)])).toEqual(["one added", "two same"]);
    expect(marksOf([rowOf(one, two)], [])).toEqual(["one removed", "two removed"]);
    expect(marksOf([rowOf(one)], [rowOf(one)])).toEqual(["one same"]);
});

test("a cube that moved is on the page once", () => {
    expect(marksOf([rowOf(one, two)], [rowOf(two, one)]).toSorted()).toEqual(["one added", "two same"]);
    expect(marksOf([rowOf(one, two)], [rowOf(one), rowOf(two)])).toEqual(["one same", "two added"]);
});

test("a picture used twice is marked where it changed", () => {
    const picture = (file: string): LessonBlock => ({ type: "image", file, alt: { vi: "", en: "" }, size: null });
    const text = line("a", "x");

    expect(marksOf([picture("p.png"), text, picture("p.png")], [picture("p.png"), text])).toEqual([
        "p.png same",
        "p.png removed",
    ]);
});

test("what took the place of another kind of block leaves nothing out", () => {
    const list: LessonBlock = {
        type: "list",
        ordered: true,
        start: 1,
        items: ["q", "w"].map((text) => ({ vi: [{ text }], en: null })),
    };

    const textsOf = (blocks: LessonBlock[]) =>
        blocks.flatMap((block) =>
            block.type === "list" ? block.items.map(({ vi }) => read(vi ?? [])) : linesOf([block]),
        );

    expect(textsOf(markedBlocks("vi", [list], [line("q", "q")]))).toEqual(["-[q]", "-[w]", "+[q]"]);
    expect(textsOf(markedBlocks("vi", [list], [{ ...list, start: 5 }]))).toEqual(["+[q]", "+[w]"]);
});
