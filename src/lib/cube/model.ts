import type { Axis, Move } from "./notation.ts";

export type Vec3 = readonly [number, number, number];
/** Face letter of the sticker's colour, or `null` for a grey one. */
export type Facelet = "U" | "R" | "F" | "D" | "L" | "B" | null;
export type Face = Exclude<Facelet, null>;
export type Facelets = readonly Facelet[];

export interface Slot {
    /** Centre of the cubie that owns this sticker. */
    position: Vec3;
    normal: Vec3;
}

const FACE_BY_NORMAL = new Map<string, Exclude<Facelet, null>>([
    ["0,1,0", "U"],
    ["1,0,0", "R"],
    ["0,0,1", "F"],
    ["0,-1,0", "D"],
    ["-1,0,0", "L"],
    ["0,0,-1", "B"],
]);

type Permutation = readonly (readonly [from: number, to: number])[];

const key = (v: Vec3) => `${v[0]},${v[1]},${v[2]}`;

/** Layers along each side of the cube. */
export type CubeSize = 3 | 4;

/** Coordinate of the outer layer, where the middle of the cube is 0 and layers are 1 apart. */
export const outerLayer = (size: CubeSize): number => (size - 1) / 2;

export const layersOf = (size: CubeSize): number[] =>
    Array.from({ length: size }, (_, layer) => layer - outerLayer(size));

function buildSlots(size: CubeSize): readonly Slot[] {
    const slots: Slot[] = [];
    const layers = layersOf(size);

    for (const x of layers) {
        for (const y of layers) {
            for (const z of layers) {
                const position: Vec3 = [x, y, z];

                for (const axis of [0, 1, 2] as const) {
                    if (Math.abs(position[axis]) !== outerLayer(size)) {
                        continue;
                    }

                    const normal: [number, number, number] = [0, 0, 0];

                    normal[axis] = Math.sign(position[axis]);
                    slots.push({ position, normal });
                }
            }
        }
    }

    return slots;
}

const slotKey = (position: Vec3, normal: Vec3) => `${key(position)}|${key(normal)}`;

const cubeOf = (size: CubeSize) => {
    const slots = buildSlots(size);

    return {
        slots,
        indexOf: new Map(slots.map(({ position, normal }, i) => [slotKey(position, normal), i])),
        // A move always shuffles the same slots, so the shuffle is worked out once per move and then
        // reused, which keeps long searches from rebuilding string keys for every sticker.
        permutations: new Map<string, Permutation>(),
    };
};

const CUBES = { 3: cubeOf(3), 4: cubeOf(4) };

export const slotsOf = (size: CubeSize): readonly Slot[] => CUBES[size].slots;

/** Slots of the 3x3, the cube of nearly every lesson. */
export const SLOTS = slotsOf(3);

/** Tells the cube by its number of stickers, so a state needs no size beside it. */
export const sizeOf = ({ length }: ArrayLike<unknown>): CubeSize => (length === slotsOf(4).length ? 4 : 3);

/** Returns the vector turned one counterclockwise quarter about the positive axis. */
function quarterTurn(v: Vec3, axis: Axis): Vec3 {
    const [x, y, z] = v;

    if (axis === 0) {
        return [x, -z, y];
    }

    if (axis === 1) {
        return [z, y, -x];
    }

    return [-y, x, z];
}

function rotateQuarterTurns(v: Vec3, axis: Axis, turns: number): Vec3 {
    let result = v;

    for (let i = 0; i < ((turns % 4) + 4) % 4; i += 1) {
        result = quarterTurn(result, axis);
    }

    return result;
}

export function rotateAngle(v: Vec3, axis: Axis, angle: number): Vec3 {
    const [x, y, z] = v;
    const c = Math.cos(angle);
    const s = Math.sin(angle);

    if (axis === 0) {
        return [x, y * c - z * s, y * s + z * c];
    }

    if (axis === 1) {
        return [x * c + z * s, y, -x * s + z * c];
    }

    return [x * c - y * s, x * s + y * c, z];
}

export const isInLayer = (position: Vec3, move: Move): boolean => move.layers.includes(position[move.axis]);

export const solvedFacelets = (size: CubeSize = 3): Facelets =>
    slotsOf(size).map((slot) => FACE_BY_NORMAL.get(key(slot.normal)) ?? null);

export function permutationOf(move: Move, size: CubeSize = 3): Permutation {
    const { slots, indexOf, permutations } = CUBES[size];
    const id = `${move.axis}:${move.layers.join(",")}:${move.turns}`;
    let permutation = permutations.get(id);

    if (!permutation) {
        const turned = (v: Vec3) => rotateQuarterTurns(v, move.axis, move.turns);

        permutation = slots.flatMap(({ position, normal }, from) => {
            if (!isInLayer(position, move)) {
                return [];
            }

            const to = indexOf.get(slotKey(turned(position), turned(normal)));

            if (to === undefined) {
                throw new Error("Slot permutation is not closed");
            }

            return [[from, to] as const];
        });
        permutations.set(id, permutation);
    }

    return permutation;
}

export function applyMove(state: Facelets, move: Move): Facelets {
    const next: Facelet[] = [...state];

    for (const [from, to] of permutationOf(move, sizeOf(state))) {
        next[to] = state[from] ?? null;
    }

    return next;
}

export function applyMoves(state: Facelets, moves: readonly Move[]): Facelets {
    return moves.reduce(applyMove, state);
}
