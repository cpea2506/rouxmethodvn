import type { Run } from "./types.ts";

export const plain = (runs: Run[]): string => runs.map((run) => run.text).join("");
