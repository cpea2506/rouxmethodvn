import type { Solve } from "./content/settings.ts";
import { applyMoves, solvedFacelets, type Facelets } from "./cube/model.ts";
import { parseAlg } from "./cube/notation.ts";
import { recentred } from "./cube/solved.ts";

export const algOf = ({ stages }: Pick<Solve, "stages">): string => stages.map(({ alg }) => alg).join(" ");

/** Returns the cube as held after inspection, recoloured to white down, green front, red left. */
export const startOf = ({ scramble, inspection }: Pick<Solve, "scramble" | "inspection">): Facelets =>
    recentred(applyMoves(solvedFacelets(), parseAlg(`${scramble} ${inspection}`)));

export const endsSolved = (solve: Solve): boolean =>
    applyMoves(startOf(solve), parseAlg(algOf(solve))).join("") === solvedFacelets().join("");
