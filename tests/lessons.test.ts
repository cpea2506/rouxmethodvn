// Opens and saves every lesson the way the editor does, which must not change a word.
import { describe, expect, test } from "bun:test";
import { EditorState } from "prosemirror-state";
import { readPublished } from "../scripts/content/published.ts";
import { sampleLessons } from "../scripts/content/sample.ts";
import type { Locale } from "../src/lib/types.ts";
import { blocksOf, documentOf } from "../src/studio/document.ts";
import { pluginsOf } from "../src/studio/plugins.ts";
import { joinedText, stable } from "../src/studio/shared/merge.ts";

const other = (locale: Locale): Locale => (locale === "vi" ? "en" : "vi");

const lessons = [
    ...sampleLessons.map(({ path, content }) => [`sample ${path}`, content.blocks] as const),
    ...readPublished().lessons.map(({ path, content }) => [path, content.blocks] as const),
];

describe.each(lessons)("%s", (_path, blocks) => {
    test.each(["vi", "en"] as const)("comes back unchanged in %s", (locale) => {
        const doc = documentOf(locale, blocks);

        doc.check();

        const state = EditorState.create({ doc, plugins: pluginsOf("t-c", doc) });
        const back = blocksOf(locale, state.doc);
        const switched = blocksOf(other(locale), documentOf(other(locale), back));

        // Anything else would look like a change by whoever saves the lesson next.
        expect(stable(back.map(joinedText)) === stable(blocks)).toBe(true);
        expect(stable(switched.map(joinedText)) === stable(blocks)).toBe(true);
    });
});
