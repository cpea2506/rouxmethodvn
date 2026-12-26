import { Schema, type DOMOutputSpec, type Node } from "prosemirror-model";
import { isCubeFields } from "../lib/content/case.ts";
import { boxStyle, shade } from "../lib/content/palette.ts";
import { isColor, isEmbed, isFields, isId, isLink, isPictureFile, isRun, isWebAddress } from "./safe.ts";

/** Runs of the other language, kept on the block so moving, copying and undo carry them along. */
const other = { default: null };

/** Tells a half of a split block, whose translation stayed whole on the other half. */
const isHalf = { default: false };

const readJson = (element: HTMLElement, name: string): unknown => {
    try {
        return JSON.parse(element.dataset[name] ?? "null");
    } catch {
        return null;
    }
};

const json = (value: unknown): string => JSON.stringify(value);

/** Reads the other language of a copied block, which any website can write on what is pasted. */
const readOther = (element: HTMLElement): unknown => {
    const other = readJson(element, "other");

    return Array.isArray(other) && other.every(isRun) ? other : null;
};

/** Writes all attributes on the element, so a copied block arrives as it left. */
const whole = (name: string, isSafe: (attrs: Record<string, unknown>) => boolean) => ({
    parseDOM: [
        {
            tag: `div[data-${name}]`,
            getAttrs: (element: HTMLElement) => {
                const attrs = readJson(element, name);

                return isFields(attrs) && isSafe(attrs) && attrs;
            },
        },
    ],
    toDOM: (node: Node): DOMOutputSpec => ["div", { [`data-${name}`]: json(node.attrs) }],
});

export const schema = new Schema({
    nodes: {
        // Names and language are part of the document, so undo covers them like the text.
        doc: {
            content: "block+",
            attrs: {
                locale: { default: "vi" },
                title: { default: { vi: "", en: "" } },
                banner: { default: { vi: "", en: "" } },
                color: { default: "" },
            },
        },
        paragraph: {
            group: "block",
            content: "inline*",
            attrs: { look: { default: null }, color: { default: null }, other, isHalf },
            parseDOM: [
                {
                    tag: "p",
                    getAttrs: (element) => ({
                        look: element.dataset.look || null,
                        color: isColor(element.dataset.tone) ? element.dataset.tone : null,
                        other: readOther(element),
                    }),
                },
            ],
            toDOM: ({ attrs }) => [
                "p",
                {
                    class: attrs.look ? `look-${attrs.look} ${attrs.look}` : null,
                    style: boxStyle(attrs.color),
                    "data-look": attrs.look,
                    "data-tone": attrs.color,
                    "data-other": attrs.other && json(attrs.other),
                },
                0,
            ],
        },
        heading: {
            group: "block",
            content: "inline*",
            attrs: { level: { default: 2 }, id: { default: "" }, other, isHalf },
            defining: true,
            parseDOM: [1, 2, 3, 4, 5, 6].map((level) => ({
                tag: `h${level}`,
                getAttrs: (element: HTMLElement) => ({
                    level: Math.min(4, Math.max(2, level)),
                    other: readOther(element),
                }),
            })),
            toDOM: ({ attrs }) => [`h${attrs.level}`, { "data-other": attrs.other && json(attrs.other) }, 0],
        },
        bullet_list: {
            group: "block list",
            content: "list_item+",
            parseDOM: [{ tag: "ul" }],
            toDOM: () => ["ul", 0],
        },
        ordered_list: {
            group: "block list",
            content: "list_item+",
            attrs: { order: { default: 1 } },
            parseDOM: [{ tag: "ol", getAttrs: (element) => ({ order: (element as HTMLOListElement).start || 1 }) }],
            toDOM: ({ attrs }) => ["ol", { start: attrs.order === 1 ? null : attrs.order }, 0],
        },
        list_item: {
            content: "paragraph list?",
            defining: true,
            parseDOM: [{ tag: "li" }],
            toDOM: () => ["li", 0],
        },
        image: {
            group: "block",
            attrs: { file: {}, alt: { default: { vi: "", en: "" } }, size: { default: null } },
            atom: true,
            draggable: true,
            ...whole("picture", ({ file, alt }) => isPictureFile(file) && isFields(alt)),
        },
        embed: {
            group: "block",
            attrs: { src: {}, openUrl: { default: "" } },
            atom: true,
            draggable: true,
            ...whole("embed", ({ src, openUrl }) => isEmbed(src) && (!openUrl || isWebAddress(openUrl))),
        },
        grid: {
            group: "block",
            // May be empty for a moment, or the library would fill it with a cube of its own.
            content: "cube*",
            parseDOM: [{ tag: "div[data-grid]" }],
            toDOM: () => ["div", { "data-grid": "" }, 0],
        },
        cube: {
            attrs: {
                id: {},
                fields: {},
                enTitle: { default: "" },
                enAlgs: { default: null },
            },
            atom: true,
            draggable: true,
            ...whole("cube", ({ id, fields }) => isId(id) && isCubeFields(fields)),
        },
        text: { group: "inline" },
        hard_break: {
            group: "inline",
            inline: true,
            selectable: false,
            parseDOM: [{ tag: "br" }],
            toDOM: () => ["br"],
        },
    },
    marks: {
        link: {
            attrs: { href: {} },
            inclusive: false,
            parseDOM: [
                {
                    tag: "a[href]",
                    getAttrs: (element) => {
                        const href = element.getAttribute("href") ?? "";

                        return isLink(href) && { href };
                    },
                },
            ],
            toDOM: ({ attrs }) => ["a", { href: attrs.href }, 0],
        },
        // Only colours chosen here are read back, so text pasted from elsewhere takes the page's own.
        color: {
            attrs: { color: {} },
            parseDOM: [
                {
                    tag: "span[data-color]",
                    getAttrs: ({ dataset: { color } }) => isColor(color) && { color },
                },
            ],
            toDOM: ({ attrs }) => [
                "span",
                { "data-color": attrs.color, style: `color: ${shade(attrs.color) ?? "inherit"}` },
                0,
            ],
        },
        strong: {
            parseDOM: [
                { tag: "strong" },
                { tag: "b", getAttrs: (element) => element.style.fontWeight !== "normal" && null },
                { style: "font-weight", getAttrs: (value) => /^(bold|[6-9]\d\d)$/.test(value) && null },
            ],
            toDOM: () => ["strong", 0],
        },
        em: {
            parseDOM: [{ tag: "em" }, { tag: "i" }, { style: "font-style=italic" }],
            toDOM: () => ["em", 0],
        },
    },
});

export const { nodes, marks } = schema;
