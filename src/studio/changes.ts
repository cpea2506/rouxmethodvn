// Lists what differs between two copies of a lesson beside what the marked page shows.
import { plain } from "../lib/content/runs.ts";
import { LOCALES, type Locale } from "../lib/types.ts";
import type { CubeBlock, LessonBlock, Words } from "./lessons.ts";
import { placesIn, stable } from "./shared/merge.ts";
import type { Stored } from "./shared/pages.ts";

interface Change {
    /** Set for words of one language. */
    locale?: Locale;
    before: string;
    after: string;
}

type Grid = Extract<LessonBlock, { type: "grid" }>;

const wordsIn = (locale: Locale, words: Words): string => plain(words[locale] ?? []);

/** Returns what a block holds that its text does not show, such as where its links lead. */
function detailsOf(locale: Locale, block: LessonBlock): string {
    const linksIn = (words: Words) => (words[locale] ?? []).flatMap(({ href }) => href ?? []);

    switch (block.type) {
        case "heading":
        case "paragraph":
            return linksIn(block).join("\n");
        case "list":
            return block.items
                .flatMap((item) => [item, ...(item.children?.items ?? [])])
                .flatMap(linksIn)
                .join("\n");
        case "grid":
            return block.cubes
                .flatMap(({ fields, enAlgs }) => [fields.scramble ?? "", ...(locale === "en" ? (enAlgs ?? []) : [])])
                .filter(Boolean)
                .join("\n");
        case "image":
        case "embed":
            return "";
    }
}

function textOf(locale: Locale, block: LessonBlock): string {
    switch (block.type) {
        case "heading":
        case "paragraph":
            return wordsIn(locale, block);
        case "list":
            return block.items
                .flatMap((item) => [item, ...(item.children?.items ?? [])])
                .map((item) => wordsIn(locale, item))
                .filter(Boolean)
                .join("\n");
        case "image":
            return `${block.file} ${block.alt[locale]}`.trim();
        case "embed":
            return block.src;
        case "grid":
            return block.cubes
                .map(({ fields, enTitle }) =>
                    [(locale === "en" && enTitle) || fields.title, fields.alg].filter(Boolean).join(": "),
                )
                .join("\n");
    }
}

/** Returns the texts that differ and that the marked page does not show. */
function changesOf(shown: Locale, before: LessonBlock | undefined, after: LessonBlock): Change[] {
    const isWritten = after.type === "heading" || after.type === "paragraph" || after.type === "list";

    const compare = (read: typeof textOf, locales: readonly Locale[] = LOCALES): Change[] =>
        locales.map((locale) => ({
            ...(isWritten || after.type === "image" ? { locale } : {}),
            before: before ? read(locale, before) : "",
            after: read(locale, after),
        }));

    const isSwapped = after.type === "embed" || (before?.type === "image" && !isSameFile(before, after));
    const others = isWritten ? LOCALES.filter((locale) => locale !== shown) : LOCALES;
    const texts = isSwapped || (!before && !isWritten) ? [] : compare(textOf, others);

    // Cubes and media read the same in both languages.
    return [...texts, ...compare(detailsOf)].filter(
        (each, i, all) => each.before !== each.after && all.findIndex((other) => stable(other) === stable(each)) === i,
    );
}

const isSameFile = (before: LessonBlock, after: LessonBlock): boolean =>
    before.type === "image" && after.type === "image" && before.file === after.file;

/** Compares each cube with itself, since a grid may hold dozens that did not change. */
function cubesOf(shown: Locale, before: LessonBlock | undefined, { cubes }: Grid): Change[] {
    const old = before?.type === "grid" ? before.cubes : [];
    const gridOf = (cube: CubeBlock): Grid => ({ type: "grid", cubes: [cube] });

    return cubes.flatMap((cube) => {
        const was = old.find(({ id }) => id === cube.id);

        // What had no words before shows its new ones on the page.
        return was ? changesOf(shown, gridOf(was), gridOf(cube)).filter((each) => each.before) : [];
    });
}

/** Lists what the page with its marks leaves out, such as names, links and the other language. */
export function changesBetween(shown: Locale, before: Stored, after: Stored): Change[] {
    const names = (["title", "banner"] as const).flatMap((name) =>
        LOCALES.map((locale) => ({ locale, before: before[name][locale], after: after[name][locale] })).filter(
            (each) => each.before !== each.after,
        ),
    );

    const places = placesIn(before.blocks, after.blocks);

    return [
        ...names,
        ...after.blocks.flatMap((block, i) => {
            const was = before.blocks[places.indexOf(i)];

            if (was && stable(was) === stable(block)) {
                return [];
            }

            return block.type === "grid" ? cubesOf(shown, was, block) : changesOf(shown, was, block);
        }),
    ];
}
