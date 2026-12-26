import { parseAlgText, playedAlg } from "./algtext.ts";
import { readArrows } from "./arrows.ts";
import { applyMoves, slotsOf, solvedFacelets, type CubeSize } from "../cube/model.ts";
import { invertAlg, parseAlg } from "../cube/notation.ts";
import { faceletString } from "../cube/snapshot.ts";
import { DEFAULT_VIEW } from "../cube/view.ts";
import { slotOf } from "../cube/stickers.ts";
import type { Arrow, CubeFields, FigureAlg, FigureData, Run, ViewMode } from "./types.ts";

const VIEW_MODES = ["cube", "back", "see-through"] as const satisfies ViewMode[];

export interface CaseSpec {
    /** Default 3. */
    size?: CubeSize;
    title?: string;
    /**
     * Moves of the case, or several ways separated by `|`. The start is the first way run backwards
     * from the solved cube.
     */
    alg?: string;
    /** Moves that lead from the solved cube to the start, whatever `alg` does. */
    scramble?: string;
    /** Keeps the scramble off the page, where it still makes the start. */
    hidesScramble?: boolean;
    /** Plays the ways of `alg` one after another, as parts of one solution. */
    steps?: boolean;
    /** Shows the start as a still picture, drawn this way. */
    still?: ViewMode;
    /** Exact start, one letter per slot with "." for a grey sticker. */
    facelets?: string;
    /** "solved" plays `alg` from the solved cube instead of towards it. */
    start?: string;
    /** Stickers to grey, named by their place on a solved cube, or at the start with `facelets`. */
    hide?: string[];
    view?: Partial<typeof DEFAULT_VIEW>;
    /** Sticker indices to fade. */
    faded?: number[];
    arrows?: Arrow[];
}

const FIELD_NAMES: readonly string[] = [
    "size",
    "title",
    "alg",
    "scramble",
    "hidesScramble",
    "steps",
    "still",
    "facelets",
    "start",
    "hide",
    "view",
    "faded",
    "arrows",
];

export const isCubeFields = (value: unknown): value is CubeFields =>
    typeof value === "object" &&
    value !== null &&
    Object.entries(value).every(([name, text]) => FIELD_NAMES.includes(name) && typeof text === "string");

const run = (text: string): Run[] => [{ text }];

/** Reads `*R U R' | U2 R = U R`, with a star for the best way and moves that differ from the text. */
export const readAlgs = (source: string, size: CubeSize = 3): FigureAlg[] =>
    source
        .split("|")
        .map((part) => part.trim())
        .filter(Boolean)
        .map((part) => {
            const [text = "", moves] = part.replace(/^\*\s*/, "").split(/\s+=\s*/);
            const parsed = parseAlgText(text, size);

            return {
                text,
                alg: moves ?? parsed?.alg ?? text,
                recommended: part.startsWith("*"),
                tags: parsed?.tags ?? [],
            };
        });

export const writeAlgs = (algs: Pick<FigureAlg, "text" | "alg" | "recommended">[], size: CubeSize = 3): string =>
    algs
        .map(({ text, alg, recommended }) => {
            const isSame = (parseAlgText(text, size)?.alg ?? text) === alg;

            return `${recommended ? "*" : ""}${text}${isSame ? "" : ` = ${alg}`}`;
        })
        .join(" | ");

/** Returns the moves that lead from the solved cube to the start. */
export function setupOf({ start, scramble, size }: Pick<CaseSpec, "start" | "scramble" | "size">, alg: string): string {
    if (scramble) {
        return scramble;
    }

    return start === "solved" || !alg ? "" : invertAlg(alg, size);
}

function startOf(id: string, spec: CaseSpec, alg: string): string {
    const { size = 3 } = spec;
    const hidden = new Set(spec.hide?.map((name) => slotOf(name, size)));

    if (spec.facelets) {
        const { length } = slotsOf(size);

        if (spec.facelets.length !== length) {
            throw new Error(`${id}: facelets must have ${length} letters`);
        }

        return [...spec.facelets].map((letter, i) => (hidden.has(i) ? "." : letter)).join("");
    }

    const base = solvedFacelets(size).map((facelet, i) => (hidden.has(i) ? null : facelet));

    return faceletString(applyMoves(base, parseAlg(setupOf(spec, alg), size)));
}

/** Reads the fields the editor keeps of a cube, which are all text. */
export function cubeSpec(fields: CubeFields): CaseSpec {
    const numbers = (value?: string) => value?.split(",").map(Number);
    const names = (value?: string) => value?.split(/\s+/).filter(Boolean);
    const [yaw, pitch] = numbers(fields.view) ?? [];
    const size = fields.size === "4" ? 4 : 3;

    return {
        size,
        title: fields.title,
        alg: fields.alg,
        scramble: fields.scramble,
        hidesScramble: fields.hidesScramble === "true",
        steps: fields.steps === "true",
        still: VIEW_MODES.find((mode) => mode === fields.still),
        facelets: fields.facelets,
        start: fields.start,
        hide: names(fields.hide),
        faded: numbers(fields.faded),
        arrows: fields.arrows ? readArrows(fields.arrows, size) : undefined,
        view: {
            ...(yaw !== undefined && !Number.isNaN(yaw) ? { yaw } : {}),
            ...(pitch !== undefined && !Number.isNaN(pitch) ? { pitch } : {}),
        },
    };
}

/** Builds the cube a case describes, the same way on the site and in the editor. */
export function buildFigure(id: string, spec: CaseSpec): FigureData {
    const algs = readAlgs(spec.alg ?? "", spec.size);

    // Reads every way once, so a wrong move stops the build and not the reader's page.
    for (const { alg } of algs) {
        parseAlg(alg, spec.size);
    }

    return {
        id,
        title: spec.title ? run(spec.title) : [],
        algs,
        ...(spec.scramble && !spec.hidesScramble ? { scramble: spec.scramble } : {}),
        ...(spec.steps ? { steps: true } : {}),
        ...(spec.still ? { still: spec.still } : {}),
        cube: {
            ...DEFAULT_VIEW,
            ...spec.view,
            facelets: startOf(id, spec, playedAlg(algs, spec.steps)),
            ...(spec.faded ? { faded: spec.faded } : {}),
            ...(spec.arrows ? { arrows: spec.arrows } : {}),
        },
    };
}
