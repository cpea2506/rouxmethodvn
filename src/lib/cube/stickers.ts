import { outerLayer, slotsOf, type CubeSize } from "./model.ts";

const FACES = [
    ["L", "R"],
    ["D", "U"],
    ["B", "F"],
] as const;

const namesOf = (size: CubeSize): readonly string[] =>
    slotsOf(size).map(({ position, normal }) => {
        const letter = (axis: 0 | 1 | 2) => {
            const face = FACES[axis][position[axis] > 0 ? 1 : 0];

            return Math.abs(position[axis]) === outerLayer(size) ? face : face.toLowerCase();
        };

        const own = ([0, 1, 2] as const).filter((axis) => normal[axis] !== 0);
        const rest = ([1, 2, 0] as const).filter((axis) => normal[axis] === 0 && position[axis] !== 0);

        return [...own, ...rest].map(letter).join("");
    });

/**
 * Names by slot, where "UFR" is the U sticker of that corner and "FUR" is its F sticker. A small
 * letter is an inner layer, so a 4x4 has the edges "UFl" and "UFr".
 */
export const STICKER_NAMES = { 3: namesOf(3), 4: namesOf(4) };

/** Orders the letters after the first, so "URF" names the same sticker as "UFR". */
const sortedName = (name: string): string => name.slice(0, 1) + [...name.slice(1)].sort().join("");

const slotsByName = (size: CubeSize) => new Map(STICKER_NAMES[size].map((name, slot) => [sortedName(name), slot]));

const SLOT_BY_NAME = { 3: slotsByName(3), 4: slotsByName(4) };

export function slotOf(name: string, size: CubeSize = 3): number {
    const slot = SLOT_BY_NAME[size].get(sortedName(name));

    if (slot === undefined) {
        throw new Error(`Unknown sticker "${name}"`);
    }

    return slot;
}

export const slotsOfPiece = (slot: number, size: CubeSize = 3): number[] => {
    const slots = slotsOf(size);
    const piece = slots[slot]?.position.join();

    return slots.flatMap(({ position }, i) => (position.join() === piece ? [i] : []));
};
