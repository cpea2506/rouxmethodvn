// Joins two people's changes to one lesson, which only clash when both changed the same place.
import { LOCALES, type Localized } from "../../lib/types.ts";
import type { LessonBlock } from "../lessons.ts";
import { isFields } from "../safe.ts";
import type { Stored } from "./pages.ts";

type Value = unknown;

/** Lists whose entries can be added, removed and moved. Any other list, such as text, is whole. */
const LISTS = new Set(["blocks", "items", "cubes"]);
/** Parts of a cube that only make sense together. */
const WHOLE = new Set(["fields", "cube"]);
const EQUAL = 3;
const RELATED = 1;

/** Writes a value the same way whatever the order of its keys, so two can be compared. */
export const stable = (value: Value): string =>
    JSON.stringify(value, (_key, each: Value) =>
        isFields(each) ? Object.fromEntries(Object.entries(each).sort(([a], [b]) => (a < b ? -1 : 1))) : each,
    ) ?? "";

/** Joins neighbouring pieces of text of one look, which the editor and the files cut differently. */
export function joined<T>(value: T): T {
    if (Array.isArray(value)) {
        return value.map(joined).reduce<Value[]>((all, each) => {
            const last = all.at(-1);

            if (
                isFields(last) &&
                isFields(each) &&
                typeof last.text === "string" &&
                typeof each.text === "string" &&
                stable({ ...last, text: "" }) === stable({ ...each, text: "" })
            ) {
                return [...all.slice(0, -1), { ...last, text: last.text + each.text }];
            }

            return [...all, each];
        }, []) as T;
    }

    return isFields(value)
        ? (Object.fromEntries(Object.entries(value).map(([key, each]) => [key, joined(each)])) as T)
        : value;
}

/** Joins the text of a block, but not the algorithms of a cube, which are a list of their own. */
export const joinedText = (block: LessonBlock): LessonBlock => (block.type === "grid" ? block : joined(block));

/** Returns what an entry can be known by after a change, such as its text in one language. */
function marksOf(value: Value): string[] {
    if (!isFields(value)) {
        return [];
    }

    const own = ["id", "file", "src"].flatMap((key) => {
        const name = value[key];

        return typeof name === "string" && name ? [`${key}:${name}`] : [];
    });

    const texts = LOCALES.flatMap((key) => {
        const text = value[key];

        return Array.isArray(text) && text.length ? [`${key}:${stable(text)}`] : [];
    });

    const inner = [value.cubes, value.items, isFields(value.children) ? value.children.items : []];

    return [...own, ...texts, ...inner.flatMap((list): Value[] => (Array.isArray(list) ? list : [])).flatMap(marksOf)];
}

interface Entry {
    text: string;
    marks: Set<string>;
    type: Value;
}

const entryOf = (value: Value): Entry => ({
    text: stable(value),
    marks: new Set(marksOf(value)),
    type: isFields(value) ? value.type : undefined,
});

const likeness = (a: Entry, b: Entry): number => {
    if (a.text === b.text) {
        return EQUAL;
    }

    return a.marks.isDisjointFrom(b.marks) ? 0 : RELATED;
};

/** Finds where each entry of a list went in a later copy, or -1 for one that is gone. */
export function placesIn(before: Value[], after: Value[]): number[] {
    const old = before.map(entryOf);
    const now = after.map(entryOf);
    const best = Array.from({ length: old.length + 1 }, () => new Uint16Array(now.length + 1));
    const scoreAt = (i: number, j: number) => best[i]?.[j] ?? 0;

    for (let i = old.length - 1; i >= 0; i -= 1) {
        for (let j = now.length - 1; j >= 0; j -= 1) {
            const like = likeness(old[i]!, now[j]!);
            const paired = like ? like + scoreAt(i + 1, j + 1) : 0;

            best[i]![j] = Math.max(paired, scoreAt(i + 1, j), scoreAt(i, j + 1));
        }
    }

    const places = old.map(() => -1);
    let gapOld = 0;
    let gapNow = 0;

    /** Pairs entries that were rewritten in place, which nothing but their position tells. */
    const closeGap = (i: number, j: number) => {
        const isSameLength = i - gapOld === j - gapNow;
        const isRewritten = isSameLength && old.slice(gapOld, i).every(({ type }, n) => type === now[gapNow + n]!.type);

        if (isRewritten) {
            for (let n = gapOld; n < i; n += 1) {
                places[n] = gapNow + n - gapOld;
            }
        }

        gapOld = i + 1;
        gapNow = j + 1;
    };

    for (let i = 0, j = 0; i < old.length && j < now.length;) {
        const like = likeness(old[i]!, now[j]!);

        if (like && scoreAt(i, j) === like + scoreAt(i + 1, j + 1)) {
            places[i] = j;
            closeGap(i, j);
            i += 1;
            j += 1;
        } else if (scoreAt(i + 1, j) >= scoreAt(i, j + 1)) {
            i += 1;
        } else {
            j += 1;
        }
    }

    closeGap(old.length, now.length);

    return places;
}

/** Finds where the entries went that left their place, or -1 for one that is gone. */
function movesIn(before: Value[], after: Value[], places: number[]): number[] {
    const free = new Set(after.keys()).difference(new Set(places));

    return before.map((each, i) => {
        if (places[i] !== -1) {
            return -1;
        }

        const old = entryOf(each);
        const found = [...free].find((j) => likeness(old, entryOf(after[j]))) ?? -1;

        free.delete(found);

        return found;
    });
}

export interface Merged<T> {
    value: T;
    /** Places both people changed in different ways, where the value holds what is mine. */
    clashes: number;
}

export function merged<T>(base: T, mine: T, theirs: T): Merged<T> {
    let clashes = 0;

    const clash = <V>(value: V): V => {
        clashes += 1;

        return value;
    };

    function join(key: string, old: Value, a: Value, b: Value): Value {
        const [was, one, two] = [stable(old), stable(a), stable(b)];

        if (one === two || two === was) {
            return a;
        }

        if (one === was) {
            return b;
        }

        if (LISTS.has(key) && Array.isArray(old) && Array.isArray(a) && Array.isArray(b)) {
            return joinLists(old, a, b);
        }

        if (!isFields(old) || !isFields(a) || !isFields(b) || WHOLE.has(key)) {
            return clash(a);
        }

        // Two new kinds of block have nothing in common that could be joined.
        const isOneKind = [b.type, old.type].includes(a.type) || b.type === old.type;

        if (!isOneKind) {
            return clash(a);
        }

        const keys = new Set([...Object.keys(old), ...Object.keys(a), ...Object.keys(b)]);

        return Object.fromEntries(
            [...keys].flatMap((each) => {
                const value = join(each, old[each], a[each], b[each]);

                return value === undefined ? [] : [[each, value]];
            }),
        );
    }

    function joinLists(old: Value[], a: Value[], b: Value[]): Value[] {
        const inA = placesIn(old, a);
        const inB = placesIn(old, b);
        const movedA = movesIn(old, a, inA);
        const movedB = movesIn(old, b, inB);
        const result: Value[] = [];
        let nextA = 0;
        let nextB = 0;
        /** Set while an entry that both took away may have been rewritten by both. */
        let isGone = false;

        /** Joins what others did to an entry I moved, which stays where I put it. */
        const movedByMe = (j: number): Value => {
            const i = movedA.indexOf(j);
            const theirs = Math.max(inB[i] ?? -1, movedB[i] ?? -1);

            return theirs < 0 ? a[j] : join("", old[i], a[j], b[theirs]);
        };

        /** Joins what I did to an entry others moved, unless I moved it as well. */
        const movedByThem = (j: number): Value[] => {
            const i = movedB.indexOf(j);

            if (movedA[i]! >= 0) {
                return [];
            }

            return [inA[i]! < 0 ? b[j] : join("", old[i], a[inA[i]!], b[j])];
        };

        /** Adds the entries in front of a place that both or one of the copies still has. */
        const addUpTo = (toA: number, toB: number) => {
            const mineAt = a.map((_, j) => j).slice(nextA, Math.max(nextA, toA));
            const theirsAt = b.map((_, j) => j).slice(nextB, Math.max(nextB, toB));
            const known = new Set(mineAt.map((j) => stable(a[j])));
            const isNew = (j: number) => !movedB.includes(j) && !known.has(stable(b[j]));

            // Text that both rewrote would otherwise stand there twice.
            const isDouble = isGone && theirsAt.some(isNew) && mineAt.some((j) => !movedA.includes(j));

            if (isDouble) {
                clash(undefined);
            }

            for (const j of theirsAt) {
                if (movedB.includes(j)) {
                    result.push(...movedByThem(j));
                } else if (isNew(j) && !isDouble) {
                    result.push(b[j]);
                }
            }

            result.push(...mineAt.map((j) => (movedA.includes(j) ? movedByMe(j) : a[j])));
            nextA = Math.max(nextA, toA);
            nextB = Math.max(nextB, toB);
        };

        for (const [i, each] of old.entries()) {
            const [atA, atB] = [inA[i]!, inB[i]!];
            const isMoved = movedA[i]! >= 0 || movedB[i]! >= 0;

            addUpTo(atA, atB);

            if (atA >= 0) {
                nextA = atA + 1;
            }

            if (atB >= 0) {
                nextB = atB + 1;
            }

            if (atA >= 0 && atB >= 0) {
                result.push(join("", each, a[atA], b[atB]));
                isGone = false;
            } else if (isMoved) {
                continue;
            }
            // One side took it away, which only matters when the other one worked on it.
            else if (atA >= 0 && stable(a[atA]) !== stable(each)) {
                result.push(clash(a[atA]));
            } else if (atB >= 0 && stable(b[atB]) !== stable(each)) {
                clash(undefined);
            } else if (atA < 0 && atB < 0) {
                isGone = true;
            }
        }

        addUpTo(a.length, b.length);

        return result;
    }

    return { value: join("", base, mine, theirs) as T, clashes };
}

type Name = Localized<string>;

/** Marks a name nobody has translated, which is stored twice and would seem changed twice. */
const nameOf = ({ vi, en }: Name) => ({ vi, en: en === vi ? null : en });
const nameFrom = ({ vi, en }: ReturnType<typeof nameOf>): Name => ({ vi, en: en ?? vi });

const comparable = ({ title, banner, color, blocks }: Stored) => ({
    title: nameOf(title),
    banner: nameOf(banner),
    ...(color ? { color } : {}),
    blocks: blocks.map(joinedText),
});

export function mergedLesson(base: Stored, mine: Stored, theirs: Stored): Merged<Stored> {
    const { value, clashes } = merged(comparable(base), comparable(mine), comparable(theirs));

    return {
        value: { ...value, title: nameFrom(value.title), banner: nameFrom(value.banner) },
        clashes,
    };
}
