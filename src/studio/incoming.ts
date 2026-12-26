// Brings what the server kept into the text that is being edited.
import { NodeSelection, TextSelection, type Transaction } from "prosemirror-state";
import { blocksOf, documentOf, isGone } from "./document.ts";
import type { LessonBlock } from "./lessons.ts";
import { nodes } from "./schema.ts";
import { joinedText, placesIn, stable } from "./shared/merge.ts";
import type { Stored } from "./shared/pages.ts";

/** Writes the blocks as people typed them, without the ids headings get when they are kept. */
export const writtenIn = ({ blocks }: Stored): string =>
    stable(blocks.map(joinedText).map((block) => (block.type === "heading" ? { ...block, id: "" } : block)));

/** Gives the headings the ids they got when they were kept. */
export function nameHeadings(tr: Transaction, blocks: LessonBlock[]): void {
    const { locale } = tr.doc.attrs;
    const ids = blocks.flatMap((block) => (block.type === "heading" ? [block.id] : []));

    tr.doc.forEach((node, pos) => {
        const isKept = node.type === nodes.heading && !isGone(locale, node);

        if (isKept) {
            tr.setNodeAttribute(pos, "id", ids.shift() ?? "");
        }
    });
}

/** Shows other blocks, with the cursor in the same text and the empty line it may be in. */
export function showBlocks(tr: Transaction, mine: LessonBlock[], blocks: LessonBlock[]): void {
    const { doc, selection } = tr;
    const { locale } = doc.attrs;
    const { $from, from } = selection;
    const index = Math.min($from.index(0), doc.childCount - 1);
    const start = $from.posAtIndex(index, 0);
    const block = doc.child(index);

    const next = [...documentOf(locale, blocks).children];
    const above = blocksOf(locale, doc.cut(0, start)).length;
    const places = placesIn(mine, blocks);
    const isEmpty = !blocksOf(locale, doc.cut(start, start + block.nodeSize)).length;
    const at = isEmpty ? Math.max(-1, ...places.slice(0, above)) + 1 : (places[above] ?? -1);

    if (isEmpty) {
        next.splice(at, 0, block);
    }

    tr.replaceWith(0, doc.content.size, next);

    if (at < 0) {
        return;
    }

    const pos = tr.doc.resolve(0).posAtIndex(at) + from - start;
    const node = pos < tr.doc.content.size ? tr.doc.nodeAt(pos) : null;
    const isSame = selection instanceof NodeSelection && node?.type === selection.node.type;

    tr.setSelection(
        isSame
            ? NodeSelection.create(tr.doc, pos)
            : TextSelection.near(tr.doc.resolve(Math.min(pos, tr.doc.content.size))),
    );
}
