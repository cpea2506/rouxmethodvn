import { playedAlg } from "../lib/content/algtext.ts";
import { buildFigure, cubeSpec, readAlgs, setupOf, writeAlgs } from "../lib/content/case.ts";
import { writeArrows } from "../lib/content/arrows.ts";
import type { Arrow, CubeFields, CubeSnapshot, FigureData, ViewMode } from "../lib/content/types.ts";
import {
    outerLayer,
    permutationOf,
    slotsOf,
    solvedFacelets,
    type CubeSize,
    type Facelet,
    type Facelets,
} from "../lib/cube/model.ts";
import { parseAlg } from "../lib/cube/notation.ts";
import { isSolvedBy } from "../lib/cube/solved.ts";
import { STICKER_NAMES, slotOf, slotsOfPiece } from "../lib/cube/stickers.ts";
import { DEFAULT_VIEW, MAX_PITCH } from "../lib/cube/view.ts";
import type { CubeBlock } from "./lessons.ts";

export interface DraftAlg {
    /** What the card shows, which may hold a remark beside the moves. */
    text: string;
    alg: string;
    recommended: boolean;
}

export interface CubeDraft {
    size: CubeSize;
    title: string;
    /** Every way to solve the case. Without a scramble the first one decides where the cube starts. */
    algs: DraftAlg[];
    /** Whether the algorithms are parts of one solution, played in order. */
    isStepped: boolean;
    startsSolved: boolean;
    /** Letters of a start that no algorithm here leads to, such as a scrambled example. */
    position: string | null;
    /** Grey stickers by their place on a solved cube, or at the start when there is a position. */
    hidden: number[];
    camera: { yaw: number; pitch: number };
    /** Moves from the solved cube to the start, which win over the algorithms. */
    scramble: string;
    showsScramble: boolean;
    /** Stickers that fade, named the way the grey ones are, so they stay with their pieces. */
    faded: number[];
    /** Arrows between places at the start, whatever pieces are there. */
    arrows: Arrow[];
    /** How the still picture is drawn that readers get, or null for a cube they can turn and play. */
    still: ViewMode | null;
}

/** What a click on the cube changes about a sticker. */
export type Mark = "grey" | "fade";
export type Tool = Mark | "arrow";

/** How much of the cube one click is about. */
export const SCOPES = ["sticker", "piece", "layer", "colour"] as const;
export type Scope = (typeof SCOPES)[number];

/** Marks belong to a drawn position, so they go with it once moves decide the start. */
export const UNDRAWN = { position: null, hidden: [], faded: [], arrows: [] } satisfies Partial<CubeDraft>;

export const MAX_TITLE = 120;
export const MAX_ALG = 160;
/** Cubes with fewer coloured stickers show nothing, and `verify` rejects them. */
const MIN_COLOURED = 2;

const SOLVED = { 3: solvedFacelets(3), 4: solvedFacelets(4) };

export const tidyAlg = (text: string): string =>
    text.trim().replace(/[’‘]/g, "'").replace(/[|=]/g, " ").replace(/\s+/g, " ");

/** Returns the moves the cube plays. */
export const mainAlg = ({ algs, isStepped }: CubeDraft): string => playedAlg(algs, isStepped);

/** Returns which sticker sits in each slot after some moves, by its place before the setup. */
function stickersAt(draft: CubeDraft, movesDone: number): number[] {
    const alg = mainAlg(draft);
    const { size, scramble, startsSolved, position } = draft;
    const setup = position === null ? setupOf({ size, scramble, start: startsSolved ? "solved" : "" }, alg) : "";
    const moves = [...parseAlg(setup, size), ...parseAlg(alg, size).slice(0, movesDone)];

    return moves.reduce(
        (stickers, move) => {
            const next = [...stickers];

            for (const [from, to] of permutationOf(move, size)) {
                next[to] = stickers[from] ?? to;
            }

            return next;
        },
        slotsOf(size).map((_, slot) => slot),
    );
}

const snapshotOf = (position: string): Facelets =>
    [...position].map((letter) => (letter === "." ? null : (letter as Facelet)));

const colourOf = ({ size, position }: Pick<CubeDraft, "size" | "position">, sticker: number): Facelet =>
    (position === null ? SOLVED[size] : snapshotOf(position))[sticker] ?? null;

export const startOf = (draft: CubeDraft): Facelets =>
    stickersAt(draft, 0).map((sticker) => (draft.hidden.includes(sticker) ? null : colourOf(draft, sticker)));

/** Returns the numbers of the algorithms that do not solve the cube, or of the last step. */
export function unsolvedAlgs(draft: CubeDraft): number[] {
    const { algs, isStepped } = draft;
    const start = startOf(draft);

    if (isStepped) {
        return isSolvedBy(start, mainAlg(draft)) ? [] : [algs.length];
    }

    return algs.flatMap(({ alg }, i) => (isSolvedBy(start, alg) ? [] : [i + 1]));
}

export type Problem = "alg" | "title" | "grey" | "view";

export function problemOf(draft: CubeDraft): Problem | undefined {
    const { yaw, pitch } = draft.camera;

    try {
        if (draft.algs.some(({ text, alg }) => text.length > MAX_ALG || !parseAlg(alg, draft.size))) {
            return "alg";
        }

        parseAlg(draft.scramble, draft.size);
    } catch {
        return "alg";
    }

    if (draft.title.length > MAX_TITLE) {
        return "title";
    }

    const faded = fadedPlaces(draft);

    if (startOf(draft).filter((facelet, slot) => facelet && !faded.includes(slot)).length < MIN_COLOURED) {
        return "grey";
    }

    if (![yaw, pitch].every(Number.isFinite) || Math.abs(pitch) > MAX_PITCH) {
        return "view";
    }

    return undefined;
}

const FIELDS = { grey: "hidden", fade: "faded" } as const satisfies Record<Mark, keyof CubeDraft>;

/** The mark each one takes away, since a sticker is either grey or faded. */
const RIVALS = { grey: "faded", fade: "hidden" } as const satisfies Record<Mark, keyof CubeDraft>;

/** Returns the slots that a click on one of them is about, as the cube is after some moves. */
export function reachOf(draft: CubeDraft, scope: Scope, slot: number, movesDone: number): number[] {
    const slots = slotsOf(draft.size);

    switch (scope) {
        case "sticker":
            return [slot];
        case "piece":
            return slotsOfPiece(slot, draft.size);
        case "layer": {
            const axis = slots[slot]?.normal.findIndex(Boolean) ?? 0;
            const layer = slots[slot]?.position[axis];

            return slots.flatMap(({ position }, i) => (position[axis] === layer ? [i] : []));
        }
        case "colour": {
            const colours = stickersAt(draft, movesDone).map((sticker) => colourOf(draft, sticker));

            return colours[slot] ? colours.flatMap((colour, i) => (colour === colours[slot] ? [i] : [])) : [slot];
        }
    }
}

export const markedBy = (draft: CubeDraft, tool: Mark): number[] => draft[FIELDS[tool]];

/** Gives a mark to these stickers and no others. */
export function marking(draft: CubeDraft, tool: Mark, stickers: number[]): Partial<CubeDraft> {
    // A sticker the original picture did not show has no colour to bring back or to fade.
    const marked = stickers.filter((sticker) => colourOf(draft, sticker));

    return {
        [FIELDS[tool]]: marked,
        [RIVALS[tool]]: draft[RIVALS[tool]].filter((sticker) => !marked.includes(sticker)),
    };
}

/** Marks everything a click is about, or takes the mark away where the clicked sticker has it. */
export function toggled(
    draft: CubeDraft,
    tool: Mark,
    scope: Scope,
    slot: number,
    movesDone: number,
): Partial<CubeDraft> {
    const at = stickersAt(draft, movesDone);
    const reached = reachOf(draft, scope, slot, movesDone).map((each) => at[each] ?? each);
    const before = markedBy(draft, tool);
    const others = before.filter((sticker) => !reached.includes(sticker));

    return marking(draft, tool, before.includes(at[slot] ?? slot) ? others : [...others, ...reached]);
}

/** Marks every sticker that is not marked yet, and no other. */
export const inverted = (draft: CubeDraft, tool: Mark): Partial<CubeDraft> =>
    marking(
        draft,
        tool,
        slotsOf(draft.size).flatMap((_, sticker) => (markedBy(draft, tool).includes(sticker) ? [] : [sticker])),
    );

/** Returns where the sticker in a slot after some moves was at the start. */
export const placeAtStart = (draft: CubeDraft, slot: number, movesDone: number): number =>
    stickersAt(draft, 0).indexOf(stickersAt(draft, movesDone)[slot] ?? slot);

/** Draws an arrow, gives it another colour, or takes away the one that is there already. */
export function pointed(draft: CubeDraft, { from, to, hue }: Arrow): Partial<CubeDraft> {
    const before = draft.arrows.find((arrow) => arrow.from === from && arrow.to === to);
    const others = draft.arrows.filter((arrow) => arrow !== before);

    return { arrows: before?.hue === hue ? others : [...others, { from, to, hue }] };
}

/** Returns the places the faded stickers have at the start. */
export function fadedPlaces(draft: CubeDraft): number[] {
    const start = stickersAt(draft, 0);

    return draft.faded.map((sticker) => start.indexOf(sticker)).sort((a, b) => a - b);
}

const withMarks = (draft: CubeDraft, { faded = [] }: Pick<CubeSnapshot, "faded">): CubeDraft => {
    const start = stickersAt(draft, 0);

    return { ...draft, faded: faded.map((slot) => start[slot] ?? slot) };
};

const isReadable = (alg: string, size: CubeSize): boolean => {
    try {
        return Boolean(parseAlg(alg, size));
    } catch {
        return false;
    }
};

/** Names a sticker by the layers it is in, where all inner ones count as the middle. */
const regionsOf = (size: CubeSize): string[] =>
    slotsOf(size).map(({ position, normal }) =>
        [...position.map((c) => (Math.abs(c) === outerLayer(size) ? Math.sign(c) : 0)), ...normal].join(),
    );

/** Returns the same marks on the other kind of cube. */
function carriedOver(stickers: number[], from: CubeSize, to: CubeSize): number[] {
    const regions = regionsOf(from);
    const unmarked = new Set(regions.filter((_, sticker) => !stickers.includes(sticker)));

    return regionsOf(to).flatMap((region, sticker) => (unmarked.has(region) ? [] : [sticker]));
}

/** Changes the kind of cube, and keeps what means the same on the other one. */
export function resized(draft: CubeDraft, size: CubeSize): Partial<CubeDraft> {
    const carried = (stickers: number[]) => carriedOver(stickers, draft.size, size);

    return {
        size,
        algs: draft.algs.filter(({ alg }) => isReadable(alg, size)),
        scramble: isReadable(draft.scramble, size) ? draft.scramble : "",
        ...UNDRAWN,
        ...(draft.position === null ? { hidden: carried(draft.hidden), faded: carried(draft.faded) } : {}),
    };
}

const namesOf = (slots: number[], size: CubeSize): string =>
    slots
        .toSorted((a, b) => a - b)
        .map((slot) => STICKER_NAMES[size][slot])
        .join(" ");

export function fieldsOf(draft: CubeDraft): CubeFields {
    const { yaw, pitch } = draft.camera;

    const fields = {
        size: draft.size === 3 ? "" : String(draft.size),
        title: draft.title.trim(),
        alg: writeAlgs(draft.algs, draft.size),
        steps: draft.isStepped && draft.algs.length > 1 ? "true" : "",
        scramble: draft.scramble.trim(),
        hidesScramble: draft.scramble.trim() && !draft.showsScramble ? "true" : "",
        start: draft.startsSolved && !draft.scramble.trim() && draft.position === null ? "solved" : "",
        facelets: draft.position ?? "",
        hide: namesOf(draft.hidden, draft.size),
        view: [yaw, pitch].join(),
        faded: fadedPlaces(draft).join(),
        arrows: writeArrows(draft.arrows, draft.size),
        still: draft.still ?? "",
    };

    return Object.fromEntries(Object.entries(fields).filter(([, value]) => value));
}

/** Reads what is kept of a cube, as the panel edits it. */
export function draftOf(fields: CubeFields): CubeDraft {
    const spec = cubeSpec(fields);
    const { size = 3, hide = [], arrows = [], still = null } = spec;

    const [yaw = DEFAULT_VIEW.yaw, pitch = DEFAULT_VIEW.pitch] = fields.view?.split(",").map(Number) ?? [];

    const draft: CubeDraft = {
        size,
        title: fields.title ?? "",
        algs: readAlgs(fields.alg ?? "", size).map(({ text, alg, recommended }) => ({
            text,
            alg,
            recommended,
        })),
        isStepped: fields.steps === "true",
        startsSolved: fields.start === "solved",
        position: fields.facelets ?? null,
        hidden: [...new Set(hide.map((name) => slotOf(name, size)))],
        camera: { yaw, pitch },
        scramble: fields.scramble ?? "",
        showsScramble: fields.hidesScramble !== "true",
        faded: [],
        arrows,
        still,
    };

    return withMarks(draft, spec);
}

/** Builds a cube as the site will, so the editor never shows anything else. */
export const figureOf = ({ id, fields }: Pick<CubeBlock, "id" | "fields">): FigureData =>
    buildFigure(id, cubeSpec(fields));

/** Returns the corner that faces the reader, such as "UFL", or nothing while a side does. */
export function cornerAt({ yaw, pitch }: CubeDraft["camera"]): string {
    const turn = ((yaw % 360) + 360) % 360;

    if (!pitch || turn % 90 === 0) {
        return "";
    }

    return (pitch > 0 ? "U" : "D") + ["FL", "BL", "BR", "FR"][Math.floor(turn / 90)];
}

/** Makes a cube that looks like the one before it in the lesson, or shows every colour as the first. */
export function newCube(id: string, before?: CubeDraft): Omit<CubeBlock, "type"> {
    // Marks of a drawn position are about that position only.
    const { hidden, faded } = before?.position === null ? before : UNDRAWN;

    return {
        id,
        fields: fieldsOf({
            size: before?.size ?? 3,
            title: "",
            algs: [],
            isStepped: false,
            startsSolved: false,
            position: null,
            hidden,
            camera: before?.camera ?? DEFAULT_VIEW,
            scramble: "",
            showsScramble: true,
            faded,
            arrows: [],
            still: null,
        }),
        enTitle: "",
        enAlgs: null,
    };
}
