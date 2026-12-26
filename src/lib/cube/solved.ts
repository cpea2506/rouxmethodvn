import { SLOTS, applyMoves, solvedFacelets, sizeOf, type CubeSize, type Facelet, type Facelets } from "./model.ts";
import { parseAlg } from "./notation.ts";

/** The solved cube held in each of the 24 ways, since an algorithm may turn the whole cube. */
const heldSolved = (size: CubeSize): Facelets[] =>
    ["", "x", "x2", "x'", "z", "z'"].flatMap((tilt) =>
        ["", "y", "y2", "y'"].map((turn) => applyMoves(solvedFacelets(size), parseAlg(`${tilt} ${turn}`, size))),
    );

const HELD = { 3: heldSolved(3), 4: heldSolved(4) };

/** Tells whether the moves solve every sticker that is not grey. */
export function isSolvedBy(start: Facelets, alg: string): boolean {
    const size = sizeOf(start);
    const end = applyMoves(start, parseAlg(alg, size));

    return HELD[size].some((held) => end.every((facelet, i) => facelet === null || facelet === held[i]));
}

/** Recolours a 3x3 so that its centres are where a cube with white down and green in front has them. */
export function recentred(state: Facelets): Facelets {
    const standard = solvedFacelets();
    const colours = new Map<Facelet, Facelet>();

    SLOTS.forEach(({ position }, i) => {
        if (position.filter((coordinate) => coordinate !== 0).length === 1) {
            colours.set(state[i] ?? null, standard[i] ?? null);
        }
    });

    return state.map((facelet) => colours.get(facelet) ?? facelet);
}
