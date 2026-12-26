// What the toolbar, the block menu and the keyboard can do to the document.
import { toggleMark } from "prosemirror-commands";
import type { Attrs, MarkType, Node, ResolvedPos } from "prosemirror-model";
import { liftListItem, sinkListItem } from "prosemirror-schema-list";
import { NodeSelection, TextSelection, type Command, type EditorState, type Transaction } from "prosemirror-state";
import { MARKER, withoutPrefix } from "../lib/content/present.ts";
import type { Look, Run } from "../lib/content/types.ts";
import { children, cubeOf } from "./document.ts";
import type { CubeBlock } from "./lessons.ts";
import { marks, nodes } from "./schema.ts";

/** Marks a change that takes care of the translations itself. */
export const TRANSLATED = "translated";

export type Style = "text" | "h2" | "h3" | "h4" | Look;

/** Kinds of text to choose from. */
export const STYLES = ["text", "h2", "h3", "h4", "label"] as const satisfies readonly Style[];

type Kind = (typeof STYLES)[number];

/** Looks that set text apart from the prose with a frame or a line beside it. */
export const BOXES = ["moves", "result", "note"] as const satisfies readonly Style[];

type Box = (typeof BOXES)[number];

const isBox = (look: string | null): look is Box => BOXES.some((each) => each === look);

/** Returns the look all selected text shares, or nothing when it differs. */
export function styleOf({ doc, selection }: EditorState): Style | undefined {
    const found = new Set<Style | undefined>();

    doc.nodesBetween(selection.from, selection.to, (node) => {
        if (node.type === nodes.heading) {
            found.add(`h${node.attrs.level}` as Style);
        } else if (node.type === nodes.paragraph) {
            found.add(node.attrs.look ?? "text");
        }

        return !node.isTextblock;
    });

    return found.size === 1 ? [...found][0] : undefined;
}

/** Returns the kind of text a look counts as, where text in a box is still text. */
export const kindOf = (style: Style): Kind => STYLES.find((each) => each === style) ?? "text";

/** Changes the look of the selected text, taking it out of a list first. */
export const setStyle =
    (style: Style): Command =>
    (state, dispatch, view) => {
        if (listOf(state)) {
            if (!dispatch || !view) {
                return true;
            }

            while (listOf(view.state) && outdent(view.state, view.dispatch));

            return !listOf(view.state) && setStyle(style)(view.state, view.dispatch, view);
        }

        const { doc, selection, tr } = state;
        const level = /^h([234])$/.exec(style)?.[1];

        doc.nodesBetween(selection.from, selection.to, (node, pos, parent) => {
            if (parent !== doc || !node.isTextblock) {
                return false;
            }

            const { id = "", color, other, isHalf } = node.attrs;
            const look = style === "text" ? null : style;

            if (level) {
                tr.setNodeMarkup(pos, nodes.heading, { level: Number(level), id, other, isHalf });
            } else {
                tr.setNodeMarkup(pos, nodes.paragraph, { look, color: isBox(look) ? color : null, other, isHalf });
            }

            return false;
        });

        if (!tr.docChanged) {
            return false;
        }

        dispatch?.(tr);

        return true;
    };

/** Puts the selected text in a box, or takes it out when all of it is in one already. */
export const toggleBox =
    (box: Box): Command =>
    (state, dispatch, view) =>
        setStyle(styleOf(state) === box ? "text" : box)(state, dispatch, view);

/** Returns the box around the cursor. Its lines are neighbours that readers see as one. */
export function boxOf({ doc, selection }: EditorState): { color: string | undefined; places: number[] } | undefined {
    const at = selection.$from.index(0);
    const look = doc.maybeChild(at)?.attrs.look;

    if (!isBox(look)) {
        return undefined;
    }

    const lines = children(doc);
    // A result is one line, and the next one is a box of its own.
    const isApart = (node: Node) => node.attrs.look !== look || look === "result";
    const first = look === "result" ? at : lines.slice(0, at).findLastIndex(isApart) + 1;
    const next = look === "result" ? at + 1 : lines.findIndex((node, i) => i > at && isApart(node));
    const end = next < 0 ? lines.length : next;
    let pos = 0;

    const places = lines.flatMap((node, i) => {
        const place = pos;

        pos += node.nodeSize;

        return i >= first && i < end ? [place] : [];
    });

    return { color: lines[at]?.attrs.color ?? undefined, places };
}

/** Gives the box around the cursor a colour of its own, or the usual one back. */
export const setBoxColor =
    (color?: string): Command =>
    (state, dispatch) => {
        const box = boxOf(state);

        if (!box) {
            return false;
        }

        dispatch?.(box.places.reduce((tr, pos) => tr.setNodeAttribute(pos, "color", color ?? null), state.tr));

        return true;
    };

/** Turns a look on or off for the selected text or the word at the cursor, as a colour does. */
const toggleLook =
    (type: MarkType): Command =>
    (state, dispatch) => {
        const { selection, tr } = state;
        const { $from: cursor } = selection;
        const { from, to } = wordRange(cursor);

        // At the end of a word the look is for what is typed next, not for the word just written.
        if (!selection.empty || cursor.pos >= to || !cursor.parent.type.allowsMarkType(type)) {
            return toggleMark(type)(state, dispatch);
        }

        const isOn = hasMark(state, type.name);

        dispatch?.(isOn ? tr.removeMark(from, to, type) : tr.addMark(from, to, type.create()));

        return true;
    };

export const toggleBold = toggleLook(marks.strong);
export const toggleItalic = toggleLook(marks.em);

export const hasMark = ({ doc, selection, storedMarks }: EditorState, name: string): boolean => {
    const type = marks[name]!;

    if (selection.empty) {
        return Boolean(type.isInSet(storedMarks ?? selection.$from.marks()));
    }

    return doc.rangeHasMark(selection.from, selection.to, type);
};

export const markAttr = ({ doc, selection }: EditorState, name: string): Attrs | undefined => {
    let found: Attrs | undefined;
    const type = marks[name]!;

    if (selection.empty) {
        return type.isInSet(selection.$from.marks())?.attrs;
    }

    doc.nodesBetween(selection.from, selection.to, (node) => {
        found ??= type.isInSet(node.marks)?.attrs;
    });

    return found;
};

/** Sets a colour or a link on the selected text or the word at the cursor, or takes it off. */
export const setMark =
    (name: "color" | "link", attrs?: Attrs): Command =>
    (state, dispatch) => {
        const type = marks[name];
        const { selection } = state;

        if (selection instanceof NodeSelection) {
            return false;
        }

        const { from, to } = selection.empty ? markRange(selection.$from, name) : selection;

        if (from === to) {
            return false;
        }

        const tr = state.tr.removeMark(from, to, type);

        dispatch?.(attrs ? tr.addMark(from, to, type.create(attrs)) : tr);

        return true;
    };

/** Finds the word at the cursor, so a colour or a link needs no selection first. */
function wordRange({ parent, parentOffset, pos }: ResolvedPos): { from: number; to: number } {
    const text = parent.textBetween(0, parent.content.size, "", " ");
    const before = /[\p{L}\p{M}\p{N}']*$/u.exec(text.slice(0, parentOffset))?.[0] ?? "";
    const after = /^[\p{L}\p{M}\p{N}']*/u.exec(text.slice(parentOffset))?.[0] ?? "";

    return { from: pos - before.length, to: pos + after.length };
}

function markRange($pos: ResolvedPos, name: string): { from: number; to: number } {
    const type = marks[name]!;
    const { parent } = $pos;
    const start = $pos.start();
    let from = $pos.pos;
    let to = $pos.pos;
    let offset = 0;

    for (const child of children(parent)) {
        const begin = start + offset;
        const end = begin + child.nodeSize;

        if (type.isInSet(child.marks) && begin <= $pos.pos && end >= $pos.pos) {
            from = Math.min(from, begin);
            to = Math.max(to, end);
        }

        offset += child.nodeSize;
    }

    return from === to ? wordRange($pos) : { from, to };
}

export const clearFormat: Command = (state, dispatch) => {
    const { from, to, empty } = state.selection;

    if (empty) {
        return false;
    }

    dispatch?.(state.tr.removeMark(from, to));

    return true;
};

export function listOf({ selection: { $from } }: EditorState) {
    for (let depth = $from.depth; depth > 0; depth -= 1) {
        const node = $from.node(depth);

        if (node.type === nodes.bullet_list || node.type === nodes.ordered_list) {
            return { node, pos: $from.before(depth), isInner: depth > 1 };
        }
    }

    return undefined;
}

/** Turns the selected lines into one list, which counts by itself instead of by typed numbers. */
const makeList =
    (kind: "bullet_list" | "ordered_list"): Command =>
    ({ doc, selection: { $from, $to }, tr }, dispatch) => {
        const first = $from.index(0);
        const lines = children(doc).slice(first, $to.indexAfter(0));

        if (!lines.length || lines.some((line) => !line.isTextblock)) {
            return false;
        }

        const typed = lines.map((line) => MARKER.exec(line.textContent)?.[0] ?? "");

        const items = lines.map((line, i) => {
            const { other, isHalf } = line.attrs;
            const attrs = { other: other && (typed[i] ? withoutPrefix(other as Run[], MARKER) : other), isHalf };

            return nodes.list_item.create(null, nodes.paragraph.create(attrs, line.content.cut(typed[i]!.length)));
        });

        const order = Number.parseInt(typed[0]!, 10) || 1;
        const start = $from.posAtIndex(first, 0);
        const end = $from.posAtIndex(first + lines.length, 0);
        const list = nodes[kind].create(kind === "ordered_list" ? { order } : null, items);

        tr.replaceWith(start, end, list).setMeta(TRANSLATED, true);

        // The text now sits two levels deeper, and what was selected at either end stays selected.
        const anchor = start + 3 + Math.max(0, ($from.depth ? $from.parentOffset : 0) - typed[0]!.length);
        const tail = $to.depth ? $to.parent.content.size - $to.parentOffset : 0;

        tr.setSelection(TextSelection.create(tr.doc, anchor, Math.max(anchor, start + list.nodeSize - 3 - tail)));
        dispatch?.(tr);

        return true;
    };

/** Turns text into a list, a list into the other kind, or a list of the same kind into text. */
export const toggleList =
    (kind: "bullet_list" | "ordered_list"): Command =>
    (state, dispatch) => {
        const list = listOf(state);

        if (!list) {
            return makeList(kind)(state, dispatch);
        }

        if (list.node.type === nodes[kind]) {
            return liftListItem(nodes.list_item)(state, dispatch);
        }

        dispatch?.(state.tr.setNodeMarkup(list.pos, nodes[kind], kind === "ordered_list" ? { order: 1 } : null));

        return true;
    };

/** Moves an item one level in. The lesson format stops at two levels, each of one kind. */
export const indent: Command = (state, dispatch) => {
    const list = listOf(state);
    const { $from, $to } = state.selection;

    if (!list || list.isInner || !$from.index(1)) {
        return false;
    }

    const inner = list.node.child($from.index(1) - 1).maybeChild(1);
    const items = children(list.node).slice($from.index(1), $to.index(1) + 1);

    if (items.some((item) => item.childCount > 1) || (inner && inner.type !== list.node.type)) {
        return false;
    }

    return sinkListItem(nodes.list_item)(state, dispatch);
};

export const outdent: Command = liftListItem(nodes.list_item);

export const setListStart =
    (order: number): Command =>
    (state, dispatch) => {
        const list = listOf(state);

        // An inner list always starts at one, because the lesson format has no place for its number.
        if (list?.node.type !== nodes.ordered_list || list.isInner) {
            return false;
        }

        dispatch?.(state.tr.setNodeMarkup(list.pos, null, { order }));

        return true;
    };

/** Counts on from the numbered list above, for a list that a cube or a note interrupts. */
export const continueList: Command = (state, dispatch) => {
    const list = listOf(state);

    if (!list || list.isInner || list.node.type !== nodes.ordered_list) {
        return false;
    }

    let next = 0;

    state.doc.forEach((node, offset) => {
        if (offset < list.pos && node.type === nodes.ordered_list) {
            next = node.attrs.order + node.childCount;
        }
    });

    return next > 1 && list.node.attrs.order !== next ? setListStart(next)(state, dispatch) : false;
};

/** Returns the block a position belongs to, which is a cube of a grid or a block of the page. */
export function blockAt(doc: Node, pos: number): { node: Node; pos: number } | undefined {
    const $pos = doc.resolve(pos);
    const inGrid = $pos.depth && $pos.node(1).type === nodes.grid;
    const at = inGrid ? $pos.pos : $pos.depth ? $pos.before(1) : pos;
    const node = doc.nodeAt(at);

    return node ? { node, pos: at } : undefined;
}

const selected = (tr: Transaction, pos: number): Transaction => {
    const node = tr.doc.nodeAt(pos);

    return (
        node && NodeSelection.isSelectable(node) && node.isAtom
            ? tr.setSelection(NodeSelection.create(tr.doc, pos))
            : tr.setSelection(TextSelection.near(tr.doc.resolve(pos + 1)))
    ).scrollIntoView();
};

/** Returns how deep the list or the page lies in which the place at the cursor can move. */
function depthToMove($pos: ResolvedPos): number {
    for (let depth = $pos.depth; depth > 0; depth -= 1) {
        if ($pos.node(depth).type === nodes.list_item) {
            return depth - 1;
        }
    }

    return 0;
}

/** Moves a cube within its grid, an item within its list, or a block within the page. */
export const move =
    (direction: -1 | 1, at?: number): Command =>
    (state, dispatch) => {
        const { $from } = state.selection;
        const $pos = at === undefined ? $from : state.doc.resolve(at);
        const isCube = $pos.nodeAfter?.type === nodes.cube;
        const depth = isCube ? $pos.depth : at === undefined ? depthToMove($from) : 0;

        const parent = $pos.node(depth);
        const index = $pos.index(depth);
        const target = index + direction;

        // The first cube of a grid has nowhere left to go inside it, so it leaves the grid.
        if (isCube && (target < 0 || target >= parent.childCount)) {
            return leaveGrid(direction, $pos)(state, dispatch);
        }

        if (target < 0 || target >= parent.childCount) {
            return false;
        }

        if (!dispatch) {
            return true;
        }

        const start = $pos.start(depth);
        const from = start + offsetOf(parent, index);
        const node = parent.child(index);
        const neighbour = parent.child(target);
        const to = direction < 0 ? from - neighbour.nodeSize : from + neighbour.nodeSize;
        const inner = state.selection.from - from;

        const tr = state.tr.delete(from, from + node.nodeSize).insert(to, node);
        const isText = state.selection instanceof TextSelection && inner >= 0 && inner < node.nodeSize;

        if (isText) {
            tr.setSelection(TextSelection.near(tr.doc.resolve(to + inner))).scrollIntoView();
        } else {
            selected(tr, to);
        }

        dispatch(tr);

        return true;
    };

const offsetOf = (parent: Node, index: number): number =>
    children(parent)
        .slice(0, index)
        .reduce((sum, child) => sum + child.nodeSize, 0);

const leaveGrid =
    (direction: -1 | 1, $pos: ResolvedPos): Command =>
    (state, dispatch) => {
        const grid = $pos.parent;
        const node = $pos.nodeAfter;

        if (!node) {
            return false;
        }

        if (grid.childCount === 1) {
            return move(direction, $pos.before())(state, dispatch);
        }

        if (!dispatch) {
            return true;
        }

        const at = direction < 0 ? $pos.before() : $pos.after();
        const tr = state.tr;
        const alone = nodes.grid.create(null, node);

        if (direction < 0) {
            tr.delete($pos.pos, $pos.pos + node.nodeSize).insert(at, alone);
        } else {
            tr.insert(at, alone).delete($pos.pos, $pos.pos + node.nodeSize);
        }

        dispatch(selected(tr, direction < 0 ? at + 1 : at - node.nodeSize + 1));

        return true;
    };

export const duplicate =
    (at: number): Command =>
    (state, dispatch) => {
        const node = state.doc.nodeAt(at);

        if (!node) {
            return false;
        }

        // A copy of its own, or the two blocks would look like one that was split.
        const copy = state.schema.nodeFromJSON(structuredClone(node.toJSON()));

        dispatch?.(selected(state.tr.insert(at + node.nodeSize, copy), at + node.nodeSize));

        return true;
    };

export const remove =
    (at: number): Command =>
    (state, dispatch) => {
        const node = state.doc.nodeAt(at);

        if (!node) {
            return false;
        }

        dispatch?.(state.tr.deleteRange(at, at + node.nodeSize).scrollIntoView());

        return true;
    };

/** Starts a new row of cubes at this one, or joins the row with the one above. */
export const splitGrid =
    (at: number): Command =>
    (state, dispatch) => {
        const $pos = state.doc.resolve(at);

        if ($pos.parent.type !== nodes.grid || !$pos.index()) {
            return false;
        }

        dispatch?.(selected(state.tr.split(at), at + 2));

        return true;
    };

export const joinGrid =
    (at: number): Command =>
    (state, dispatch) => {
        const $pos = state.doc.resolve(at);

        if ($pos.parent.type !== nodes.grid || $pos.index()) {
            return false;
        }

        const before = $pos.before();

        if (state.doc.resolve(before).nodeBefore?.type !== nodes.grid) {
            return false;
        }

        dispatch?.(selected(state.tr.join(before), at - 2));

        return true;
    };

/** Tells an English line that was emptied, while its Vietnamese text is still in the lesson. */
export const isAwaitingText = (doc: Node, node: Node): boolean =>
    doc.attrs.locale === "en" && !node.content.size && Boolean(node.attrs.other);

/** Adds a block after the one at a position, or in place of an empty line. */
export const insertAfter =
    (node: Node, at?: number): Command =>
    (state, dispatch) => {
        const near = blockAt(state.doc, at ?? state.selection.from);
        const isInGrid = near?.node.type === nodes.cube;

        const isEmptyLine =
            near?.node.type === nodes.paragraph && !near.node.content.size && !isAwaitingText(state.doc, near.node);

        const tr = state.tr;

        if (!near) {
            dispatch?.(selected(tr.insert(state.doc.content.size, node), state.doc.content.size));
        } else if (isInGrid && node.type === nodes.cube) {
            const to = near.pos + near.node.nodeSize;

            dispatch?.(selected(tr.insert(to, node), to));
        } else {
            const block = node.type === nodes.cube ? nodes.grid.create(null, node) : node;
            const inner = node.type === nodes.cube ? 1 : 0;
            const end = isInGrid ? state.doc.resolve(near.pos).after() : near.pos + near.node.nodeSize;

            if (isEmptyLine) {
                tr.replaceWith(near.pos, end, block);
            } else {
                tr.insert(end, block);
            }

            dispatch?.(selected(tr, (isEmptyLine ? near.pos : end) + inner));
        }

        return true;
    };

export const setAttrs =
    (at: number, attrs: Attrs): Command =>
    (state, dispatch) => {
        const node = state.doc.nodeAt(at);

        if (!node) {
            return false;
        }

        const tr = state.tr.setNodeMarkup(at, null, { ...node.attrs, ...attrs });

        if (state.selection instanceof NodeSelection && state.selection.from === at) {
            tr.setSelection(NodeSelection.create(tr.doc, at));
        }

        dispatch?.(tr);

        return true;
    };

export function findCube(doc: Node, id: string): { cube: CubeBlock; pos: number } | undefined {
    let found: { cube: CubeBlock; pos: number } | undefined;

    doc.descendants((node, pos) => {
        if (node.type === nodes.cube && node.attrs.id === id) {
            found = { cube: cubeOf(node), pos };
        }

        return node.type === nodes.grid;
    });

    return found;
}
