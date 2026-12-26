import { describe, expect, test } from "bun:test";
import { applyMoves, solvedFacelets } from "../src/lib/cube/model.ts";
import { parseAlg } from "../src/lib/cube/notation.ts";
import { CubePlayer } from "../src/lib/cube/player.ts";
import { slotOf } from "../src/lib/cube/stickers.ts";

const ALG = "R U2 R' U'";
const after = (alg: string) => applyMoves(solvedFacelets(), parseAlg(alg));
const player = (): CubePlayer => new CubePlayer({ alg: ALG, initial: solvedFacelets() });

/** Runs until nothing moves, with a limit so a mistake cannot hang the tests. */
function finish(cube: CubePlayer, delta = 16): void {
    for (let i = 0; i < 1000 && cube.tick(delta); i += 1);
}

describe("player", () => {
    test("starts from the cube its moves solve", () => {
        const cube = new CubePlayer({ alg: ALG });

        cube.seek(4);
        expect(cube.frame().state).toEqual(solvedFacelets());
    });

    test("plays to the end and stops there", () => {
        const cube = player();

        cube.play();
        finish(cube);
        expect([cube.progress, cube.isPlaying, cube.isAnimating]).toEqual([4, false, false]);
        expect(cube.frame()).toEqual({ state: after(ALG), faded: undefined });
    });

    test("plays again from the start once it is at the end", () => {
        const cube = player();

        cube.seek(4);
        cube.play();
        expect(cube.progress).toBe(0);
    });

    test("rests on whole moves after a pause", () => {
        const cube = player();

        cube.play();
        cube.tick(520 * 0.7);
        cube.pause();
        finish(cube);
        expect(cube.frame().state).toEqual(after("R"));

        cube.play();
        cube.tick(760 * 0.2);
        cube.pause();
        finish(cube);
        expect(cube.frame().state).toEqual(after("R"));
    });

    test("steps one move each way, and no further than the ends", () => {
        const cube = player();

        cube.step(1, false);
        finish(cube);
        cube.step(1, true);
        expect(cube.frame().state).toEqual(after("R U2"));

        cube.step(-1, false);
        finish(cube);
        expect(cube.frame().state).toEqual(after("R"));

        cube.step(-1, true);
        cube.step(-1, true);
        expect(cube.progress).toBe(0);
    });

    test("counts a second press before the first move has ended", () => {
        const cube = player();

        cube.step(1, false);
        cube.tick(100);
        cube.step(1, false);
        finish(cube);
        expect(cube.progress).toBe(2);
    });

    test("seeks to whole moves within the algorithm", () => {
        const cube = player();

        cube.seek(99);
        expect(cube.progress).toBe(4);
        cube.seek(-3);
        expect(cube.progress).toBe(0);
        cube.seek(2.4);
        expect(cube.frame().state).toEqual(after("R U2"));
    });

    test("carries faded stickers along with their pieces", () => {
        const cube = new CubePlayer({ alg: "U", initial: solvedFacelets(), faded: [slotOf("UFR")] });

        cube.seek(1);
        const { faded } = cube.frame();

        expect(faded?.filter(Boolean)).toHaveLength(1);
        expect(faded?.[slotOf("UFL")]).toBeTruthy();
    });
});
