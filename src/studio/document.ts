// Turns a lesson into the document of one language and back. The other language rides along.
import type { Mark, Node } from "prosemirror-model";
import type { Run } from "../lib/content/types.ts";
import type { OutlineItem } from "../lib/Outline.svelte";
import { hasVietnamese, isListed } from "../lib/text.ts";
import type { Locale } from "../lib/types.ts";
import type { CubeBlock, Lesson, LessonBlock, LessonItem, Words } from "./lessons.ts";
import { marks, nodes, schema } from "./schema.ts";

const otherOf = (locale: Locale): Locale => (locale === "vi" ? "en" : "vi");

function marksOf({ bold, italic, color, href }: Run): Mark[] {
    return [
        ...(href ? [marks.link.create({ href })] : []),
        ...(color ? [marks.color.create({ color })] : []),
        ...(bold ? [marks.strong.create()] : []),
        ...(italic ? [marks.em.create()] : []),
    ];
}

const inline = (runs: Run[]): Node[] =>
    runs.flatMap((run) =>
        run.text
            .split(/(\n)/)
            .filter(Boolean)
            .map((text) => (text === "\n" ? nodes.hard_break.create() : schema.text(text, marksOf(run)))),
    );

const contentIn = (locale: Locale, words: Words): Node[] => inline(words[locale] ?? words[otherOf(locale)] ?? []);

const paragraph = (locale: Locale, words: Words, look: string | null = null, color: string | null = null): Node =>
    nodes.paragraph.create({ look, color, other: words[otherOf(locale)] }, contentIn(locale, words));

function listOf(locale: Locale, ordered: boolean, order: number, items: LessonItem[]): Node {
    const content = items.map((item) =>
        nodes.list_item.create(null, [
            paragraph(locale, item),
            ...(item.children ? [listOf(locale, item.children.ordered, 1, item.children.items)] : []),
        ]),
    );

    return ordered ? nodes.ordered_list.create({ order }, content) : nodes.bullet_list.create(null, content);
}

function nodeOf(locale: Locale, block: LessonBlock): Node {
    switch (block.type) {
        case "heading":
            return nodes.heading.create(
                { level: block.level, id: block.id, other: block[otherOf(locale)] },
                contentIn(locale, block),
            );
        case "paragraph":
            return paragraph(locale, block, block.look, block.color);
        case "list":
            return listOf(locale, block.ordered, block.start, block.items);
        case "image":
            return nodes.image.create({ file: block.file, alt: block.alt, size: block.size });
        case "embed":
            return nodes.embed.create({ src: block.src, openUrl: block.openUrl });
        case "grid":
            return nodes.grid.create(
                null,
                block.cubes.map((cube) => nodes.cube.create({ ...cube })),
            );
    }
}

export const documentOf = (
    locale: Locale,
    blocks: LessonBlock[],
    names: Partial<Pick<Lesson, "title" | "banner" | "color">> = {},
): Node =>
    nodes.doc.create(
        { locale, ...names },
        blocks.length ? blocks.map((block) => nodeOf(locale, block)) : [nodes.paragraph.create()],
    );

/** Lists the fields in one order, because runs are compared as text. */
function runOf({ text, bold, italic, color, href }: Run): Run {
    return {
        text,
        ...(bold ? { bold } : {}),
        ...(italic ? { italic } : {}),
        ...(color ? { color } : {}),
        ...(href ? { href } : {}),
    };
}

export function runsOf(node: Node): Run[] {
    const runs: Run[] = [];

    node.forEach((child) => {
        if (child.type === nodes.hard_break) {
            return void runs.push({ text: "\n" });
        }

        const find = (name: string) => child.marks.find((mark) => mark.type.name === name);

        runs.push(
            runOf({
                text: child.text ?? "",
                bold: Boolean(find("strong")),
                italic: Boolean(find("em")),
                color: find("color")?.attrs.color,
                href: find("link")?.attrs.href,
            }),
        );
    });

    return runs;
}

/** Writes runs as the document holds them, with each break apart and equal neighbours joined. */
const comparable = (runs: Run[]): string => JSON.stringify(runsOf(schema.node("paragraph", null, inline(runs))));

const isBlank = (node: Node): boolean => !node.textContent.trim();

/** Emptying the English text leaves the Vietnamese one, while empty Vietnamese text is deleted. */
export const isGone = (locale: Locale, node: Node): boolean => isBlank(node) && (locale === "vi" || !node.attrs.other);

function wordsOf(locale: Locale, node: Node): Words {
    const own = runsOf(node);
    const other = node.attrs.other as Run[] | null;

    if (isBlank(node)) {
        return { vi: other, en: null };
    }

    const isSame = other !== null && comparable(own) === comparable(other);

    // Text nobody has translated is stored in one language, so the other one follows its changes.
    return locale === "vi"
        ? { vi: own, en: isSame ? null : other }
        : { vi: other ?? own, en: isSame || !other ? null : own };
}

function itemsOf(locale: Locale, list: Node): LessonItem[] {
    return children(list).flatMap((item): LessonItem[] => {
        const [text, inner] = children(item);

        if (!text) {
            return [];
        }

        const deeper = inner ? itemsOf(locale, inner) : [];

        if (isGone(locale, text)) {
            return deeper;
        }

        return [
            {
                ...wordsOf(locale, text),
                ...(deeper.length
                    ? {
                          children: {
                              ordered: inner?.type === nodes.ordered_list,
                              // The lesson format holds two levels, so a deeper pasted one joins the second.
                              items: deeper.flatMap(({ children: rest, ...words }) => [words, ...(rest?.items ?? [])]),
                          },
                      }
                    : {}),
            },
        ];
    });
}

export const children = (node: Node): Node[] => Array.from({ length: node.childCount }, (_, i) => node.child(i));

export const cubeOf = (node: Node): CubeBlock => ({ type: "cube", ...node.attrs }) as CubeBlock;

/** Reads the document back into blocks, leaving out those with nothing in them. */
export function blocksOf(locale: Locale, doc: Node): LessonBlock[] {
    return children(doc).flatMap((node): LessonBlock[] => {
        const { attrs } = node;

        switch (node.type) {
            case nodes.heading:
                if (isGone(locale, node)) {
                    return [];
                }

                return [{ type: "heading", level: attrs.level, id: attrs.id, ...wordsOf(locale, node) }];
            case nodes.paragraph:
                if (isGone(locale, node)) {
                    return [];
                }

                return [
                    {
                        type: "paragraph",
                        look: attrs.look,
                        ...(attrs.color ? { color: attrs.color } : {}),
                        ...wordsOf(locale, node),
                    },
                ];
            case nodes.bullet_list:
            case nodes.ordered_list: {
                const items = itemsOf(locale, node);
                const ordered = node.type === nodes.ordered_list;

                return items.length ? [{ type: "list", ordered, start: attrs.order ?? 1, items }] : [];
            }
            case nodes.image:
                return [{ type: "image", file: attrs.file, alt: attrs.alt, size: attrs.size }];
            case nodes.embed:
                return [{ type: "embed", src: attrs.src, openUrl: attrs.openUrl }];
            default:
                return [{ type: "grid", cubes: children(node).map(cubeOf) }];
        }
    });
}

/** Lists the headings of a lesson by where they are, as its page does. */
export function outlineOf(doc: Node): OutlineItem[] {
    const items: OutlineItem[] = [];

    doc.forEach((node, pos) => {
        const level = node.attrs.level as number | undefined;
        const title = node.textContent;

        if (level && level <= 3 && isListed(title)) {
            items.push({ id: String(pos), title, level });
        }
    });

    return items;
}

/** Tells whether both languages show the same text, because one of them has none of its own. */
const isShared = (node: Node): boolean => {
    const other = node.attrs.other as Run[] | null;

    return !other || comparable(runsOf(node)) === comparable(other);
};

/** Tells whether readers of the English page see Vietnamese here, in whichever language it shows. */
export function lacksEnglish(node: Node): boolean {
    if (node.type === nodes.cube) {
        const { fields, enTitle } = cubeOf(node);

        return !enTitle && hasVietnamese(fields.title ?? "");
    }

    return "other" in node.attrs && hasVietnamese(node.textContent) && isShared(node);
}
