import type { CubeSnapshot, FigureData } from "../content/types.ts";
import type { Facelet, Facelets } from "./model.ts";
import type { View } from "./view.ts";

const FACES = new Set(["U", "R", "F", "D", "L", "B"]);

export function snapshotFacelets(snapshot: CubeSnapshot): Facelets {
    return [...snapshot.facelets].map((char): Facelet => (FACES.has(char) ? (char as Facelet) : null));
}

export const faceletString = (facelets: readonly Facelet[]): string =>
    facelets.map((facelet) => facelet ?? ".").join("");

const viewOf = ({ yaw, pitch }: CubeSnapshot): View => ({ yaw, pitch });

/** Returns how a cube looks, the same wherever it is shown. */
export const lookOf = ({ cube, still }: Pick<FigureData, "cube" | "still">) => ({
    initial: snapshotFacelets(cube),
    faded: cube.faded,
    arrows: cube.arrows,
    view: viewOf(cube),
    still: Boolean(still),
    mode: still,
});
