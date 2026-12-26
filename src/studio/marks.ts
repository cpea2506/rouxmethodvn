// Marks what differs between two copies of a lesson, so a review shows it in its place on the page.
import type { Mark, Run } from "../lib/content/types.ts";
import type { Locale } from "../lib/types.ts";
import type { CubeBlock, LessonBlock, LessonItem, Words } from "./lessons.ts";
import { joined, placesIn, stable } from "./shared/merge.ts";

const wordsOf = (runs: Run[]): Run[] =>
    runs.flatMap((run) => (run.text.match(/\S+\s*|\s+/g) ?? []).map((text) => ({ ...run, text })));

const markedAs = (mark: Mark, runs: Run[]): Run[] => runs.map((run) => ({ ...run, mark }));

/** Compares two texts word by word, of which a word in another colour or with another link is a new one. */
export function markedRuns(before: Run[], after: Run[]): Run[] {
    const old = wordsOf(before);
    const now = wordsOf(after);
    const oldKeys = old.map((run) => stable({ ...run, text: run.text.trim() }));
    const nowKeys = now.map((run) => stable({ ...run, text: run.text.trim() }));
    const longest = Array.from({ length: old.length + 1 }, () => new Uint16Array(now.length + 1));
    const lengthAt = (i: number, j: number) => longest[i]?.[j] ?? 0;

    for (let i = old.length - 1; i >= 0; i -= 1) {
        for (let j = now.length - 1; j >= 0; j -= 1) {
            longest[i]![j] =
                oldKeys[i] === nowKeys[j]
                    ? 1 + lengthAt(i + 1, j + 1)
                    : Math.max(lengthAt(i + 1, j), lengthAt(i, j + 1));
        }
    }

    const all: Run[] = [];
    let added: Run[] = [];
    let i = 0;

    // What was taken out comes before what took its place, however the two were matched.
    const settle = () => {
        all.push(...markedAs("added", added));
        added = [];
    };

    for (let j = 0; i < old.length || j < now.length;) {
        if (i < old.length && j < now.length && oldKeys[i] === nowKeys[j]) {
            settle();
            all.push(now[j]!);
            i += 1;
            j += 1;
        } else if (j >= now.length || (i < old.length && lengthAt(i + 1, j) >= lengthAt(i, j + 1))) {
            all.push(...markedAs("removed", [old[i]!]));
            i += 1;
        } else {
            added.push(now[j]!);
            j += 1;
        }
    }

    settle();

    return joined(all);
}

/** Pairs the entries of two lists, and leaves an entry that is gone where it was. */
function paired<T>(before: T[], after: T[]): { was?: T; is?: T }[] {
    const places = placesIn(before, after);
    const pairs: { was?: T; is?: T }[] = after.map((is, j) => ({ was: before[places.indexOf(j)], is }));

    for (const [i, was] of before.entries()) {
        if (places[i] === -1) {
            pairs.splice(i ? pairs.findIndex((pair) => pair.was === before[i - 1]) + 1 : 0, 0, { was });
        }
    }

    return pairs;
}

const cubesIn = (blocks: LessonBlock[]): string[] =>
    blocks.flatMap((block) => (block.type === "grid" ? block.cubes.map(({ id }) => id) : []));

/** Tells whether two copies are one block that changed, and not one in the place of another. */
function isSameBlock(was: LessonBlock, is: LessonBlock): boolean {
    if (was.type === "image" && is.type === "image") {
        return was.file === is.file;
    }

    if (was.type === "embed" && is.type === "embed") {
        return was.src === is.src;
    }

    const isText = ({ type }: LessonBlock) => type === "heading" || type === "paragraph";

    return was.type === is.type || (isText(was) && isText(is));
}

/** Marks two copies for a reader of one language, with what was taken out still in its old place. */
export function markedBlocks(locale: Locale, before: LessonBlock[], after: LessonBlock[]): LessonBlock[] {
    const runsIn = ({ vi, en }: Words): Run[] => (locale === "vi" ? (vi ?? en) : (en ?? vi)) ?? [];
    /** Cubes that only moved, which stand where they are now and not where they were as well. */
    const kept = new Set(cubesIn(after));

    /** Marks text word by word, or as a whole when its look changed, since then no word tells. */
    function textOf(was: Words | undefined, is: Words | undefined, isRestyled = false): Partial<Words> {
        const runs =
            was && is && !isRestyled
                ? markedRuns(runsIn(was), runsIn(is))
                : joined(is ? markedAs("added", runsIn(is)) : markedAs("removed", was ? runsIn(was) : []));

        return { [locale]: runs };
    }

    function itemsOf(old: LessonItem[], now: LessonItem[], isRestyled: boolean): LessonItem[] {
        return paired(old, now).map(({ was, is }) => {
            const item = (is ?? was)!;
            const inner = is?.children ?? was?.children;

            return {
                ...item,
                ...textOf(was, is, isRestyled),
                ...(inner
                    ? {
                          children: {
                              ...inner,
                              items: itemsOf(was?.children?.items ?? [], is?.children?.items ?? [], isRestyled),
                          },
                      }
                    : {}),
            };
        });
    }

    function cubesOf(old: CubeBlock[], now: CubeBlock[]): CubeBlock[] {
        return paired(old, now).flatMap(({ was, is }): CubeBlock[] => {
            if (is) {
                return [was && stable(was) === stable(is) ? is : { ...is, mark: "added" }];
            }

            return was && !kept.has(was.id) ? [{ ...was, mark: "removed" }] : [];
        });
    }

    function blocksOf(was: LessonBlock | undefined, is: LessonBlock | undefined): LessonBlock[] {
        if (was && is && !isSameBlock(was, is)) {
            return [...blocksOf(was, undefined), ...blocksOf(undefined, is)];
        }

        if (was && is && stable(was) === stable(is)) {
            return [is];
        }

        const block = (is ?? was)!;

        switch (block.type) {
            case "heading":
            case "paragraph": {
                const lookOf = (each: LessonBlock) => stable({ ...each, id: "", vi: [], en: [] });
                const isRestyled = Boolean(was && is) && lookOf(was!) !== lookOf(is!);

                return [{ ...block, ...textOf(was as Words | undefined, is as Words | undefined, isRestyled) }];
            }
            case "list": {
                const old = was as typeof block | undefined;
                const isRestyled = Boolean(old && is) && (old!.ordered !== block.ordered || old!.start !== block.start);

                return [{ ...block, items: itemsOf(old?.items ?? [], is ? block.items : [], isRestyled) }];
            }
            case "grid": {
                const old = was as typeof block | undefined;
                const cubes = cubesOf(old?.cubes ?? [], is ? block.cubes : []);

                return cubes.length ? [{ ...block, cubes }] : [];
            }
            case "image":
            case "embed":
                return [{ ...block, mark: is ? "added" : "removed" }];
        }
    }

    return paired(before, after).flatMap(({ was, is }) => blocksOf(was, is));
}
