// Checks the 3x3 cube, which everything the lessons show is built on.
import { describe, expect, test } from "bun:test";
import { applyMoves, solvedFacelets, type Face, type Facelets } from "../src/lib/cube/model.ts";
import { parseAlg } from "../src/lib/cube/notation.ts";
import { cubeProblems } from "../src/lib/cube/pieces.ts";
import { isSolvedBy, recentred } from "../src/lib/cube/solved.ts";
import { slotOf } from "../src/lib/cube/stickers.ts";

const SOLVED = solvedFacelets();
const SCRAMBLE = "D2 F' L2 B U R2 M' F2 r U' x B2 L' E2 y S";

const after = (moves: string) => applyMoves(SOLVED, parseAlg(moves));

/** Moves the stickers of one place to another, as if the cube was taken apart. */
function rebuilt(state: Facelets, moves: readonly [from: string, to: string][]): Facelets {
    const next = [...state];

    for (const [from, to] of moves) {
        next[slotOf(to)] = state[slotOf(from)] ?? null;
    }

    return next;
}

test.each<[string[], Face]>([
    [["UFR", "UR", "UBR"], "F"],
    [["FDR", "FR", "FUR"], "D"],
    [["DBR", "DR", "DFR"], "B"],
    [["BUR", "BR", "BDR"], "U"],
    [["RUF", "R", "RDB"], "R"],
])("shows at %j after R the colour of %s", (places, colour) => {
    expect(places.map((place) => after("R")[slotOf(place)])).toEqual([colour, colour, colour]);
});

describe("solving", () => {
    test("counts a cube that is held another way", () => {
        expect(isSolvedBy(after("R U R'"), "R U' R' x y2")).toBe(true);
        expect(isSolvedBy(after("R U R'"), "R U R'")).toBe(false);
    });

    test("leaves grey stickers out", () => {
        const onlyLeft = after("U").map((facelet) => (facelet === "L" ? facelet : null));

        expect(isSolvedBy(onlyLeft, "U'")).toBe(true);
        expect(isSolvedBy(onlyLeft, "")).toBe(false);
    });

    test("holds a turned cube the usual way again", () => {
        expect(recentred(after("x y"))).toEqual(SOLVED);
    });
});

describe("a possible cube", () => {
    test("is every one that moves can reach", () => {
        const moves = parseAlg(SCRAMBLE);
        const problems = moves.flatMap((_, i) => cubeProblems(applyMoves(SOLVED, moves.slice(0, i + 1))));

        expect(problems).toEqual([]);
    });

    test.each<[string, [string, string][]]>([
        [
            "one edge is flipped",
            [
                ["UF", "FU"],
                ["FU", "UF"],
            ],
        ],
        [
            "one corner is twisted",
            [
                ["UFR", "FUR"],
                ["FUR", "RUF"],
                ["RUF", "UFR"],
            ],
        ],
        [
            "two pieces are swapped",
            [
                ["UF", "UB"],
                ["FU", "BU"],
                ["UB", "UF"],
                ["BU", "FU"],
            ],
        ],
        [
            "its centres are not where turns can bring them",
            [
                ["U", "F"],
                ["F", "U"],
            ],
        ],
    ])("is not one where %s", (problem, moves) => {
        expect(cubeProblems(rebuilt(SOLVED, moves))).toEqual([problem]);
        expect(cubeProblems(rebuilt(after("R U F2 L'"), moves)).length).toBeGreaterThan(0);
    });

    test("has no piece with one colour twice, or two opposite ones", () => {
        const painted = (colour: Face) => SOLVED.map((facelet, i) => (i === slotOf("FU") ? colour : facelet));

        expect(cubeProblems(painted("U"))[0]).toContain("has a colour twice");
        expect(cubeProblems(painted("D"))[0]).toContain("has opposite colours");
        expect(cubeProblems(painted("R"))[0]).toContain("is there twice");
    });

    test("is judged by its coloured stickers only", () => {
        expect(
            cubeProblems(
                rebuilt(SOLVED, [
                    ["UF", "FU"],
                    ["FU", "UF"],
                ]).with(slotOf("D"), null),
            ),
        ).toEqual([]);
    });
});
