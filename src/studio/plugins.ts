import { baseKeymap, chainCommands, exitCode } from "prosemirror-commands";
import { dropCursor } from "prosemirror-dropcursor";
import { history, redo, redoDepth, undo, undoDepth } from "prosemirror-history";
import { InputRule, inputRules, wrappingInputRule } from "prosemirror-inputrules";
import { keymap } from "prosemirror-keymap";
import { DOMSerializer, Fragment, Slice, type Node } from "prosemirror-model";
import { splitListItem } from "prosemirror-schema-list";
import {
    NodeSelection,
    Plugin,
    Selection,
    TextSelection,
    type Command,
    type EditorState,
    type Transaction,
} from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import type { Run } from "../lib/content/types.ts";
import { normalizeText } from "../lib/text.ts";
import {
    TRANSLATED,
    indent,
    insertAfter,
    isAwaitingText,
    listOf,
    move,
    outdent,
    setStyle,
    toggleBold,
    toggleBox,
    toggleItalic,
} from "./commands.ts";
import { children, lacksEnglish, runsOf } from "./document.ts";
import { nodes, schema } from "./schema.ts";

type Place = { node: Node; pos: number };

const textsOf = (doc: Node): Place[] => {
    const found: Place[] = [];

    doc.descendants((node, pos) => {
        if ("other" in node.attrs) {
            found.push({ node, pos });
        }
    });

    return found;
};

/** Leaves the translation of a split block on the half that has text. */
function keepOnOneHalf(tr: Transaction): void {
    const owners = new Map<Run[], Place[]>();

    for (const place of textsOf(tr.doc)) {
        const { other } = place.node.attrs;

        if (other) {
            owners.set(other, [...(owners.get(other) ?? []), place]);
        }
    }

    for (const places of owners.values()) {
        const kept = places.find(({ node }) => node.textContent) ?? places[0];

        for (const { node, pos } of places) {
            if (pos !== kept?.pos) {
                tr.setNodeMarkup(pos, null, {
                    ...node.attrs,
                    other: null,
                    isHalf: Boolean(node.textContent),
                });
            }
        }
    }
}

/** Returns what the other language shows for a block, which is the same text without a translation. */
const otherText = (node: Node): Run[] => node.attrs.other ?? (node.attrs.isHalf ? [] : runsOf(node));

/**
 * Keeps the other language in step. Splitting a block leaves its translation on one half, and
 * joining two blocks joins their translations.
 */
function keepTranslations(transactions: readonly Transaction[], old: Node, tr: Transaction): void {
    keepOnOneHalf(tr);

    const map = (at: number, side: -1 | 1) => transactions.reduce((pos, each) => each.mapping.map(pos, side), at);
    const joined = new Map<number, Node[]>();

    for (const { node, pos } of textsOf(old)) {
        const from = map(pos + 1, 1);
        const to = map(pos + node.nodeSize - 1, -1);

        // Deleted text takes its translation with it. Text that moved into a neighbour does not.
        if (!node.textContent || to <= from) {
            continue;
        }

        const $from = tr.doc.resolve(from);

        if (!$from.depth || !("other" in $from.parent.attrs)) {
            continue;
        }

        joined.set($from.before(), [...(joined.get($from.before()) ?? []), node]);
    }

    const kept = new Set(textsOf(tr.doc).map(({ node }) => node.attrs.other));

    for (const [pos, parts] of joined) {
        const isMoved = parts.length === 1 && kept.has(parts[0]?.attrs.other);

        if (isMoved || parts.every(({ attrs }) => !attrs.other)) {
            continue;
        }

        const texts = parts.map((part) => otherText(part)).filter((runs) => runs.length);
        const other = texts.length === 1 ? texts[0] : texts.flatMap((runs, i) => (i ? [{ text: " " }, ...runs] : runs));

        tr.setNodeMarkup(pos, null, { ...tr.doc.nodeAt(pos)?.attrs, other });
    }
}

const MAX_PREFIX = 40;

/** Returns how the ids of a lesson's new cubes begin, which no other lesson may share. */
export function cubePrefixOf(path: string): string {
    const name = normalizeText(path)
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

    if (name === path.replaceAll("/", "-") && name.length <= MAX_PREFIX) {
        return `${name}-c`;
    }

    // Lost accents and a cut end can make two names equal, which the number tells apart.
    const sum = [...path].reduce((all, letter) => (all * 31 + letter.codePointAt(0)!) >>> 0, 7);

    return `${name.slice(0, MAX_PREFIX - 8)}-${sum.toString(36)}-c`;
}

/** Tells ids made for one lesson, and not those of a lesson whose name only begins the same. */
const isOwnId = (id: string, prefix: string): boolean => id.startsWith(prefix) && /^\d+$/.test(id.slice(prefix.length));

/** Gives a copied cube an id of its own, because readers mark cubes as learned by their id. */
function keepCubesApart(tr: Transaction, prefix: string, known: Set<string>): void {
    const used = new Set<string>();
    const copies: Place[] = [];

    tr.doc.descendants((node, pos) => {
        if (node.type !== nodes.cube) {
            return node.type === nodes.grid;
        }

        const { id } = node.attrs;
        // A cube pasted from another lesson would share its id with the one there.
        const isForeign = !known.has(id) && !isOwnId(id, prefix);

        if (used.has(id) || isForeign) {
            copies.push({ node, pos });
        }

        used.add(id);

        return false;
    });

    for (const { node, pos } of copies) {
        const id = nextId(used, prefix);

        used.add(id);
        tr.setNodeMarkup(pos, null, {
            ...node.attrs,
            id,
        });
    }
}

export function nextId(used: Set<string>, prefix: string): string {
    const numbers = [...used].flatMap((id) => (isOwnId(id, prefix) ? [Number(id.slice(prefix.length))] : []));

    return `${prefix}${Math.max(0, ...numbers) + 1}`;
}

function dropEmptyGrids(tr: Transaction): void {
    const empty: number[] = [];

    tr.doc.forEach((node, offset) => {
        if (node.type === nodes.grid && !node.childCount) {
            empty.push(offset);
        }
    });

    for (const pos of empty.reverse()) {
        tr.delete(pos, pos + 2);
    }
}

const keeper = (prefix: string, known: Set<string>) =>
    new Plugin({
        appendTransaction(transactions, old, state) {
            if (!transactions.some((tr) => tr.docChanged)) {
                return null;
            }

            if (transactions.some((tr) => tr.getMeta("history$") || tr.getMeta(TRANSLATED))) {
                // Cubes of others can come in with a save, and their ids are as good as those from before.
                for (const id of cubeIds(state.doc)) {
                    known.add(id);
                }

                return null;
            }

            const tr = state.tr;

            keepTranslations(transactions, old.doc, tr);
            keepCubesApart(tr, prefix, known);
            dropEmptyGrids(tr);

            return tr.docChanged ? tr : null;
        },
    });

/** Marks what is left to translate and lays cubes out as on the reading page. */
function decorationsOf({ doc }: EditorState): DecorationSet {
    const found: Decoration[] = [];

    doc.descendants((node, pos) => {
        const end = pos + node.nodeSize;

        if (doc.attrs.locale === "en" && lacksEnglish(node)) {
            found.push(Decoration.node(pos, end, { class: "untranslated" }));
        }

        if (node.type === nodes.grid) {
            found.push(Decoration.node(pos, end, { class: node.childCount > 1 ? "gallery" : "gallery alone" }));
        }

        return !node.isTextblock;
    });

    return DecorationSet.create(doc, found);
}

const painter = new Plugin<DecorationSet>({
    state: {
        init: (_, state) => decorationsOf(state),
        apply: (tr, value, _old, state) => (tr.docChanged ? decorationsOf(state) : value),
    },
    props: {
        decorations(state) {
            return this.getState(state);
        },
    },
});

/** Steps through the history. Changing the language is no edit, so it never takes its own press. */
const travel =
    (go: Command, depthOf: (state: EditorState) => number): Command =>
    (state, dispatch, view) => {
        if (!go(state, dispatch)) {
            return false;
        }

        const hasSwitched = view && view.state.doc.attrs.locale !== state.doc.attrs.locale;

        if (dispatch && hasSwitched && depthOf(view.state)) {
            go(view.state, dispatch);
        }

        return true;
    };

export const stepBack = travel(undo, undoDepth);
export const stepForward = travel(redo, redoDepth);

const breakLine: Command = (state, dispatch) => {
    dispatch?.(state.tr.replaceSelectionWith(nodes.hard_break.create()).scrollIntoView());

    return true;
};

/** Looks that often run over several lines. Every other look is for one line alone. */
const CONTINUED = new Set(["moves", "note"]);

/** Goes on with the same look on the next line, and leaves it from an empty one. */
const continueLook: Command = (state, dispatch) => {
    const { $from, empty } = state.selection;
    const { parent } = $from;
    const { look, color, other } = parent.attrs;

    if (!empty || !CONTINUED.has(look) || $from.parentOffset < parent.content.size) {
        return false;
    }

    const tr = parent.content.size
        ? state.tr.split($from.pos, 1, [{ type: parent.type, attrs: { look, color } }])
        : state.tr.setNodeMarkup($from.before(), null, { look: null, other });

    dispatch?.(tr.scrollIntoView());

    return true;
};

/**
 * Moves the cursor past an emptied English line instead of deleting it, since that would delete
 * its Vietnamese text as well. The block menu still deletes both.
 */
const passAwaiting =
    (side: -1 | 1): Command =>
    (state, dispatch) => {
        const { $from, empty } = state.selection;
        const isAtEdge = $from.parentOffset === (side < 0 ? 0 : $from.parent.content.size);

        if (!(state.selection instanceof TextSelection) || !empty || !isAtEdge) {
            return false;
        }

        const edge = state.doc.resolve(side < 0 ? $from.before() : $from.after());
        const next = Selection.findFrom(edge, side, true);
        const isNear = [$from.parent, next?.$from.parent].some((node) => node && isAwaitingText(state.doc, node));

        if (!isNear) {
            return false;
        }

        if (next) {
            dispatch?.(state.tr.setSelection(next).scrollIntoView());
        }

        return true;
    };

export const writeBelow: Command = (state, dispatch) =>
    state.selection instanceof NodeSelection && insertAfter(nodes.paragraph.create())(state, dispatch);

/** Selects one text first and the lesson on a second press, so typing rarely replaces it all. */
const selectText: Command = (state, dispatch) => {
    const { $from, $to, from, to } = state.selection;
    const start = $from.start();
    const end = $from.end();
    const isWhole = from === start && to === end;

    if (!$from.parent.isTextblock || !$from.sameParent($to) || isWhole) {
        return false;
    }

    dispatch?.(state.tr.setSelection(TextSelection.create(state.doc, start, end)));

    return true;
};

const keys: Record<string, Command> = {
    "Mod-a": selectText,
    "Mod-z": stepBack,
    "Mod-y": stepForward,
    "Shift-Mod-z": stepForward,
    "Mod-b": toggleBold,
    "Mod-i": toggleItalic,
    "Mod-Alt-0": setStyle("text"),
    "Mod-Alt-1": setStyle("h2"),
    "Mod-Alt-2": setStyle("h3"),
    "Mod-Alt-3": setStyle("h4"),
    "Mod-Alt-4": toggleBox("moves"),
    "Mod-Alt-5": toggleBox("result"),
    "Mod-Alt-6": toggleBox("note"),
    Enter: chainCommands(writeBelow, splitListItem(nodes.list_item), continueLook),
    "Shift-Enter": chainCommands(writeBelow, exitCode, breakLine),
    Backspace: passAwaiting(-1),
    "Mod-Backspace": passAwaiting(-1),
    "Shift-Backspace": passAwaiting(-1),
    Delete: passAwaiting(1),
    "Mod-Delete": passAwaiting(1),
    // Stays in the list even where an item cannot go deeper, or typing would go on elsewhere.
    Tab: (state, dispatch) => indent(state, dispatch) || Boolean(listOf(state)),
    "Shift-Tab": outdent,
    "Alt-ArrowUp": move(-1),
    "Alt-ArrowDown": move(1),
};

/** Typing `## ` at the start of a line makes a heading, as many writing apps do. */
const headingRule = new InputRule(/^(#{1,3})\s$/, (state, match, start, end) => {
    const $start = state.doc.resolve(start);

    if ($start.depth !== 1) {
        return null;
    }

    return state.tr.delete(start, end).setNodeMarkup($start.before(), nodes.heading, {
        level: (match[1]?.length ?? 1) + 1,
        id: "",
        other: $start.parent.attrs.other,
    });
});

const rules = inputRules({
    rules: [
        headingRule,
        wrappingInputRule(/^\s*[-*]\s$/, nodes.bullet_list),
        wrappingInputRule(
            /^(\d+)\.\s$/,
            nodes.ordered_list,
            (match) => ({ order: Number(match[1]) }),
            (match, node) => node.childCount + node.attrs.order === Number(match[1]),
        ),
    ],
});

const withoutOther = (fragment: Fragment): Fragment =>
    Fragment.from(
        children(schema.topNodeType.create(null, fragment)).map((node) =>
            node.isText || node.isAtom
                ? node
                : node.type.create(
                      "other" in node.attrs ? { ...node.attrs, other: null } : node.attrs,
                      withoutOther(node.content),
                      node.marks,
                  ),
        ),
    );

/**
 * Notes the language on copied text. Pasted into the other language it leaves its translation
 * behind, or the two languages would change places.
 */
function clipboard(): Plugin {
    let copiedIn = "";
    let pastedFrom = "";

    const serializer = DOMSerializer.fromSchema(schema);

    const noting = Object.assign(Object.create(serializer) as DOMSerializer, {
        serializeFragment(...args: Parameters<DOMSerializer["serializeFragment"]>) {
            const result = serializer.serializeFragment(...args);

            for (const element of (result as DocumentFragment).querySelectorAll("[data-other]")) {
                element.setAttribute("data-in", copiedIn);
            }

            return result;
        },
    });

    return new Plugin({
        props: {
            clipboardSerializer: noting,
            transformCopied(slice, view) {
                copiedIn = view.state.doc.attrs.locale;

                return slice;
            },
            transformPastedHTML(html) {
                pastedFrom = /data-in="(vi|en)"/.exec(html)?.[1] ?? "";

                return html;
            },
            transformPasted(slice, view) {
                const isForeign = pastedFrom !== "" && pastedFrom !== view.state.doc.attrs.locale;

                pastedFrom = "";

                return isForeign ? new Slice(withoutOther(slice.content), slice.openStart, slice.openEnd) : slice;
            },
        },
    });
}

export const pluginsOf = (cubePrefix: string, doc: Node): Plugin[] => [
    rules,
    keymap(keys),
    // Escape closes what is on top, while the text would answer it first and select a block.
    keymap({ ...baseKeymap, Escape: () => false }),
    history({ depth: 500 }),
    dropCursor({ width: 3, class: "drop-line", color: false }),
    keeper(cubePrefix, cubeIds(doc)),
    clipboard(),
    painter,
];

/** Returns where the next text without English is, starting over at the end. */
export function nextUntranslated({ doc, selection }: EditorState) {
    const found: number[] = [];

    doc.descendants((node, pos) => {
        if (lacksEnglish(node)) {
            found.push(pos);
        }
    });

    return { count: found.length, pos: found.find((pos) => pos > selection.from) ?? found[0] };
}

export const cubeIds = (doc: Node): Set<string> =>
    new Set(
        children(doc).flatMap((block) =>
            block.type === nodes.grid ? children(block).map(({ attrs }) => attrs.id as string) : [],
        ),
    );
