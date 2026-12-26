import { SLOTS, solvedFacelets, type Face, type Facelets } from "./model.ts";
import { recentred } from "./solved.ts";

interface Piece {
    key: string;
    /** Indices into `SLOTS`, one per sticker of the piece. */
    slots: readonly number[];
}

const PIECES: readonly Piece[] = [...Map.groupBy(SLOTS.keys(), (i) => SLOTS[i]!.position.join())].map(
    ([key, slots]) => ({ key, slots }),
);

const SOLVED = solvedFacelets();
const OPPOSITE: Record<Face, Face> = { U: "D", D: "U", R: "L", L: "R", F: "B", B: "F" };
const normalOf = (slot: number) => SLOTS[slot]!.normal;

const FACE_NORMAL = new Map(SLOTS.map(({ normal }, i) => [SOLVED[i]!, normal]));

/** Tells apart a real corner from its mirror image, which has the same colours the other way round. */
function handedness(directions: readonly (readonly number[])[]): number {
    const [a, b, c] = directions as [number[], number[], number[]];

    return (
        a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) -
        a[1]! * (b[0]! * c[2]! - b[2]! * c[0]!) +
        a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!)
    );
}

const identityOf = (colours: readonly Face[]): string => [...colours].sort().join("");

const isMirrored = (slots: readonly number[], colours: readonly Face[]): boolean =>
    handedness(slots.map(normalOf)) !== handedness(colours.map((face) => FACE_NORMAL.get(face)!));

function pieceProblem(state: Facelets, { slots }: Piece): string | undefined {
    const colours = slots.flatMap((i) => state[i] ?? []);

    if (new Set(colours).size !== colours.length) {
        return "has a colour twice";
    }

    if (colours.some((colour) => colours.includes(OPPOSITE[colour]))) {
        return "has opposite colours";
    }

    return colours.length === 3 && isMirrored(slots, colours) ? "is mirrored" : undefined;
}

/** Counts how often two pieces have to change places, which moves only do an even number of times. */
function swapsIn(places: readonly number[]): number {
    const left = [...places];
    let swaps = 0;

    for (let i = 0; i < left.length; i += 1) {
        while (left[i] !== i) {
            const to = left[i]!;

            [left[i], left[to]] = [left[to]!, to];
            swaps += 1;
        }
    }

    return swaps;
}

/** Returns how far a corner is twisted, 0 to 2, counted the same way round on every corner. */
function twistOf(slots: readonly number[], colours: readonly Face[]): number {
    const [x, y, z] = SLOTS[slots[0]!]!.position;
    const order = x * y * z > 0 ? [1, 2, 0] : [1, 0, 2];
    const vertical = slots[colours.findIndex((colour) => colour === "U" || colour === "D")]!;

    return order.indexOf(normalOf(vertical).findIndex((v) => v !== 0));
}

/** Tells whether an edge would have to be turned over with a quarter turn of F or B. */
function isFlipped(slots: readonly number[], colours: readonly Face[]): boolean {
    const leading = (names: readonly Face[]) => names.findIndex((name) => name === "U" || name === "D");

    const lead = (names: readonly Face[]) =>
        leading(names) < 0 ? names.findIndex((name) => name === "F" || name === "B") : leading(names);

    return lead(colours) !== lead(slots.map((slot) => SOLVED[slot]!));
}

/** Returns why no moves lead from the solved cube to a fully coloured one whose pieces are all real. */
function unreachable(state: Facelets): string[] {
    const fixed = recentred(state);
    const centres = PIECES.filter(({ slots }) => slots.length === 1).map(({ slots }) => slots[0]!);
    const three = (["U", "R", "F"] as const).map((face) => centres.find((slot) => SOLVED[slot] === face)!);

    const areCentresReal =
        centres.every((slot) => fixed[slot] === SOLVED[slot]) &&
        !isMirrored(
            three,
            three.map((slot) => state[slot]!),
        ) &&
        !centres.some((a) =>
            centres.some((b) => SOLVED[b] === OPPOSITE[SOLVED[a]!] && state[b] !== OPPOSITE[state[a]!]),
        );

    if (!areCentresReal) {
        return ["its centres are not where turns can bring them"];
    }

    const kinds = [2, 3].map((count) => {
        const pieces = PIECES.filter(({ slots }) => slots.length === count);
        const homes = pieces.map(({ slots }) => identityOf(slots.map((i) => SOLVED[i]!)));

        return pieces.map(({ slots }) => {
            const colours = slots.map((i) => fixed[i]!);

            return { slots, colours, home: homes.indexOf(identityOf(colours)) };
        });
    });

    const [edges = [], corners = []] = kinds;
    const swaps = kinds.reduce((sum, pieces) => sum + swapsIn(pieces.map(({ home }) => home)), 0);
    const flips = edges.filter(({ slots, colours }) => isFlipped(slots, colours)).length;
    const twist = corners.reduce((sum, { slots, colours }) => sum + twistOf(slots, colours), 0);

    return [
        ...(flips % 2 ? ["one edge is flipped"] : []),
        ...(twist % 3 ? ["one corner is twisted"] : []),
        ...(swaps % 2 ? ["two pieces are swapped"] : []),
    ];
}

/** Lists what makes a 3x3 impossible, as far as its coloured stickers tell. */
export function cubeProblems(state: Facelets): string[] {
    const seen = new Set<string>();

    const problems = PIECES.flatMap((piece) => {
        const colours = piece.slots.flatMap((i) => state[i] ?? []);
        const identity = identityOf(colours);
        const isWhole = colours.length === piece.slots.length;
        const problem = pieceProblem(state, piece) ?? (isWhole && seen.has(identity) ? "is there twice" : undefined);

        if (isWhole) {
            seen.add(identity);
        }

        return problem ? [`the piece at ${piece.key} ${problem}`] : [];
    });

    return problems.length || state.includes(null) ? problems : unreachable(state);
}
