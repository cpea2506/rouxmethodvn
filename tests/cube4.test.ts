// Checks the 4x4 cube, above all how its moves are written in the lessons.
import { describe, expect, test } from "bun:test";
import { buildFigure, cubeSpec } from "../src/lib/content/case.ts";
import { applyMoves, outerLayer, sizeOf, slotsOf, solvedFacelets } from "../src/lib/cube/model.ts";
import { invertAlg, isMove, parseAlg } from "../src/lib/cube/notation.ts";
import { STICKER_NAMES, slotOf } from "../src/lib/cube/stickers.ts";
import { fieldsOf, draftOf, problemOf, resized, startOf } from "../src/studio/draft.ts";

const SOLVED = solvedFacelets(4);

const after = (alg: string) => applyMoves(SOLVED, parseAlg(alg, 4));

/** Returns the pieces with a wrong sticker, as "edge" or another kind with its place. */
const unsolvedAfter = (alg: string): string[] => {
    const end = after(alg);

    const places = slotsOf(4).flatMap(({ position }, i) => {
        const faces = position.filter((c) => Math.abs(c) === outerLayer(4)).length;

        return end[i] === SOLVED[i] ? [] : [`${["", "centre", "edge", "corner"][faces]} ${position.join()}`];
    });

    return [...new Set(places)];
};

const draftFrom = (fields: Record<string, string>) => draftOf(fields);

describe("moves", () => {
    test("every move comes back after four turns", () => {
        for (const move of ["R", "r", "Rr", "Rw", "2R", "M", "E", "S", "u", "Ff", "x", "y", "z"]) {
            expect(after(`${move} ${move}`)).not.toEqual(SOLVED);
            expect(after(`${move} ${move} ${move} ${move}`)).toEqual(SOLVED);
        }
    });

    test("a small letter is the inner layer and a pair is both", () => {
        expect(after("r")).toEqual(after("2R"));
        expect(after("Rr")).toEqual(after("R r"));
        expect(after("Rw")).toEqual(after("Rr"));
        expect(after("Rr Ll'")).toEqual(after("x"));
        expect(after("M")).toEqual(after("r' l"));
    });

    test("only a 4x4 knows them", () => {
        expect(isMove("Rr2", 4)).toBe(true);
        expect(isMove("Rr2")).toBe(false);
        expect(isMove("Rl", 4)).toBe(false);
        expect(parseAlg("r")[0]?.layers).toHaveLength(2);
    });

    test("run backwards", () => {
        const alg = "Rr2 U' r D2 Ll' M x";

        expect(after(`${alg} ${invertAlg(alg, 4)}`)).toEqual(SOLVED);
    });
});

// Known algorithms do what they are for only if a small letter is the inner layer alone.
describe("known algorithms", () => {
    test("the edge flip turns over one edge", () => {
        expect(unsolvedAfter("r2 B2 U2 l U2 r' U2 r U2 F2 r F2 l' B2 r2")).toEqual([
            "edge -0.5,1.5,1.5",
            "edge 0.5,1.5,1.5",
        ]);
    });

    test("the edge flip with both layers keeps the centres and the blocks", () => {
        const pieces = unsolvedAfter("Rr2 B2 U2 Ll U2 Rr' U2 Rr U2 F2 Rr F2 Ll' B2 Rr2");

        expect(pieces.every((piece) => piece.split(",")[1] === "1.5" && !piece.startsWith("centre"))).toBe(true);
    });

    test("the edge swap moves two opposite edges", () => {
        expect(unsolvedAfter("r2 U2 r2 Uu2 r2 Uu2 U2")).toEqual([
            "edge -0.5,1.5,-1.5",
            "edge -0.5,1.5,1.5",
            "edge 0.5,1.5,-1.5",
            "edge 0.5,1.5,1.5",
        ]);
    });

    test("the last two edges move three pieces", () => {
        for (const alg of ["r U2 r D r' U2 r D' r2’", "r2 D r' U2 r D' r' U2 r'"]) {
            const pieces = unsolvedAfter(alg);

            expect(pieces).toHaveLength(3);
            expect(pieces.every((piece) => piece.startsWith("edge"))).toBe(true);
        }
    });
});

describe("stickers", () => {
    test("have a name each", () => {
        expect(new Set(STICKER_NAMES[4]).size).toBe(96);
        expect(STICKER_NAMES[4].map((name) => slotOf(name, 4))).toEqual(SOLVED.map((_, i) => i));
        expect(STICKER_NAMES[4]).toContain("UFr");
    });
});

describe("a cube in the editor", () => {
    const fields = { size: "4", alg: "Rr2 U2 Rr2 Uu2 Rr2 Uu2", hide: "Ubl UFr", view: "45,33.5" };

    test("is kept as it was written", () => {
        const draft = draftFrom(fields);

        expect(draft.size).toBe(4);
        expect(fieldsOf(draft)).toEqual(fields);
        expect(sizeOf(startOf(draft))).toBe(4);
        expect(buildFigure("a", cubeSpec(fields)).cube.facelets).toHaveLength(96);
    });

    test("changes its size and drops what the other cube cannot do", () => {
        const draft = draftFrom({ hide: "UF UB U", alg: "R U | r U", view: "45,33.5" });
        const big = { ...draft, ...resized(draft, 4) };

        expect(fieldsOf(big)).toMatchObject({ size: "4", alg: "R U | r U", view: "45,33.5" });
        // Every edge of a 3x3 is two on a 4x4, and every centre is four.
        expect(big.hidden).toHaveLength(8);
        expect(resized(big, 3).hidden).toEqual(draft.hidden.toSorted((a, b) => a - b));
        expect(problemOf(big)).toBeUndefined();

        const wide = draftFrom(fields);
        const small = { ...wide, ...resized(wide, 3) };

        expect(small.algs).toEqual([]);
        expect(problemOf(small)).toBeUndefined();
    });
});
