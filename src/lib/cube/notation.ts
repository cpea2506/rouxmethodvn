import { layersOf, outerLayer, type CubeSize } from "./model.ts";

export type Axis = 0 | 1 | 2;

export interface Move {
    axis: Axis;
    /** Coordinates along `axis` of the layers that turn. */
    layers: readonly number[];
    /** Counterclockwise quarter turns about the positive axis, -1, 1 or 2. */
    turns: -1 | 1 | 2;
    label: string;
}

type BaseMove = Omit<Move, "label">;

// `turns` is the direction of the plain (clockwise seen from outside) move.
const FACES = {
    R: { axis: 0, side: 1, turns: -1 },
    L: { axis: 0, side: -1, turns: 1 },
    U: { axis: 1, side: 1, turns: -1 },
    D: { axis: 1, side: -1, turns: 1 },
    F: { axis: 2, side: 1, turns: -1 },
    B: { axis: 2, side: -1, turns: 1 },
} as const;

const SLICES = { M: "L", E: "D", S: "F" } as const;
const ROTATIONS = { x: "R", y: "U", z: "F" } as const;

function movesOf(size: CubeSize): Map<string, BaseMove> {
    const outer = outerLayer(size);
    const layers = layersOf(size);
    const moves = new Map<string, BaseMove>();

    for (const [face, { axis, side, turns }] of Object.entries(FACES)) {
        const add = (names: string[], turning: number[]) =>
            names.forEach((name) => moves.set(name, { axis, turns, layers: turning }));

        const small = face.toLowerCase();
        const inner = side * (outer - 1);

        add([face], [side * outer]);

        // The 4x4 lessons write the inner layer alone as `r` and both layers as `Rr`, while `r` is
        // both layers on a 3x3, where the inner one is `M`.
        if (size === 3) {
            add([small, `${face}w`], [side * outer, inner]);
        } else {
            add([small, `2${face}`], [inner]);
            add([`${face}${small}`, `${face}w`], [side * outer, inner]);
        }
    }

    for (const [name, face] of Object.entries(SLICES)) {
        const { axis, turns } = FACES[face];

        moves.set(name, { axis, turns, layers: layers.filter((layer) => Math.abs(layer) !== outer) });
    }

    for (const [name, face] of Object.entries(ROTATIONS)) {
        const { axis, turns } = FACES[face];

        moves.set(name, { axis, turns, layers });
    }

    return moves;
}

const MOVES = { 3: movesOf(3), 4: movesOf(4) };

const TOKEN = /^(2?[A-Za-z][a-z]?)(2?)('?)(2?)$/;

/** Accepts the typographic variants used on the source site (’ and 2'). */
export function parseAlg(alg: string, size: CubeSize = 3): Move[] {
    const tokens = alg
        .replace(/[’‘]/g, "'")
        .replace(/[()[\]]/g, " ")
        .split(/\s+/)
        .filter(Boolean);

    return tokens.map((token) => {
        const [, name = "", doubleBefore, prime, doubleAfter] = TOKEN.exec(token) ?? [];
        const base = MOVES[size].get(name);

        if (!base) {
            throw new Error(`Unknown move "${token}" in "${alg}"`);
        }

        const isDouble = doubleBefore === "2" || doubleAfter === "2";
        const turns = isDouble ? 2 : prime ? (-base.turns as -1 | 1) : base.turns;

        return { ...base, turns, label: token };
    });
}

export function isMove(token: string, size: CubeSize = 3): boolean {
    try {
        return parseAlg(token, size).length === 1;
    } catch {
        return false;
    }
}

export function invertAlg(alg: string, size: CubeSize = 3): string {
    return parseAlg(alg, size)
        .reverse()
        .map(({ label }) => {
            if (label.endsWith("2") || label.endsWith("2'")) {
                return label.replace("'", "");
            }

            return label.endsWith("'") ? label.slice(0, -1) : `${label}'`;
        })
        .join(" ");
}
