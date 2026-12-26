// Checks what each editor command does to the blocks and to the text of the other language.
import { describe, expect, test } from "bun:test";
import {
    AllSelection,
    EditorState,
    NodeSelection,
    TextSelection,
    type Command,
    type Transaction,
} from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type { Locale } from "../src/lib/types.ts";
import {
    clearFormat,
    continueList,
    duplicate,
    indent,
    insertAfter,
    joinGrid,
    move,
    outdent,
    remove,
    setListStart,
    setMark,
    setStyle,
    splitGrid,
    styleOf,
    toggleBold,
    toggleBox,
    toggleList,
} from "../src/studio/commands.ts";
import { blocksOf, documentOf, runsOf } from "../src/studio/document.ts";
import type { CubeBlock, LessonBlock, Words } from "../src/studio/lessons.ts";
import { cubePrefixOf, nextUntranslated, pluginsOf } from "../src/studio/plugins.ts";
import { nodes } from "../src/studio/schema.ts";

const words = (vi: string, en: string | null): Words => ({
    vi: [{ text: vi }],
    en: en === null ? null : [{ text: en }],
});

const text = (vi: string, en: string | null): LessonBlock => ({
    type: "paragraph",
    look: null,
    ...words(vi, en),
});

const numbered = (): LessonBlock => ({
    type: "list",
    ordered: true,
    start: 1,
    items: [words("a", "x"), words("b", "y"), words("c", "z")],
});

const cube = (id: string): CubeBlock => ({
    type: "cube",
    id,
    fields: { title: id },
    enTitle: "",
    enAlgs: null,
});

const grid = (...ids: string[]): LessonBlock => ({ type: "grid", cubes: ids.map(cube) });

const cubeNode = (id: string) => nodes.cube.create({ ...cube(id) });

/** An editor without a page, which is all the commands need. */
class Editor {
    state: EditorState;

    constructor(
        blocks: LessonBlock[],
        readonly locale: Locale = "vi",
    ) {
        const doc = documentOf(locale, blocks);

        this.state = EditorState.create({ doc, plugins: pluginsOf("t-c", doc) });
    }

    readonly dispatch = (tr: Transaction): void => {
        this.state = this.state.apply(tr);
    };

    run(command: Command): boolean {
        // Commands of two steps read the state between them from the view.
        return command(this.state, this.dispatch, this as unknown as EditorView);
    }

    /** Selects a piece of text, or puts the cursor before it. */
    select(piece: string, isRange = false): this {
        let at = -1;

        this.state.doc.descendants((node, pos) => {
            if (at < 0 && node.text?.includes(piece)) {
                at = pos + node.text.indexOf(piece);
            }
        });

        if (at < 0) {
            throw new Error(`No text ${piece}`);
        }

        const range = TextSelection.create(this.state.doc, at, isRange ? at + piece.length : at);

        this.dispatch(this.state.tr.setSelection(range));

        return this;
    }

    /** Presses a key as the browser would, telling whether the editor answers it. */
    press(key: string, shiftKey = false, ctrlKey = false): boolean {
        const event = {
            key,
            shiftKey,
            ctrlKey,
            keyCode: 0,
            preventDefault() {},
        } as unknown as KeyboardEvent;

        const view = this as unknown as EditorView;

        return this.state.plugins.some((plugin) => plugin.props.handleKeyDown?.call(plugin, view, event) === true);
    }

    cursor(at: number): this {
        this.dispatch(this.state.tr.setSelection(TextSelection.create(this.state.doc, at)));

        return this;
    }

    split(): void {
        this.dispatch(this.state.tr.split(this.state.selection.from));
    }

    delete(from: number, to: number): void {
        this.dispatch(this.state.tr.delete(from, to));
    }

    get selectedCube(): unknown {
        const { selection } = this.state;

        return selection instanceof NodeSelection ? (selection.node.attrs.id as unknown) : undefined;
    }

    /** The blocks in short, each text as Vietnamese/English and `-` where one is missing. */
    get blocks(): string {
        const plain = (runs: Words["vi"]) => runs?.map((run) => run.text).join("") ?? "-";
        const pair = ({ vi, en }: Words) => `${plain(vi)}/${plain(en)}`;

        return blocksOf(this.locale, this.state.doc)
            .map((block) => {
                switch (block.type) {
                    case "heading":
                        return `h${block.level}:${pair(block)}`;
                    case "paragraph":
                        return `${block.look ?? "p"}:${pair(block)}`;
                    case "list": {
                        const items = block.items.map(
                            (item) => pair(item) + (item.children ? `[${item.children.items.map(pair).join()}]` : ""),
                        );

                        return `${block.ordered ? `ol${block.start}` : "ul"}(${items.join()})`;
                    }
                    case "grid":
                        return `grid(${block.cubes.map(({ id }) => id).join()})`;
                    case "image":
                        return block.file;
                    case "embed":
                        return block.src;
                }
            })
            .join(" ");
    }
}

describe("translations follow their text", () => {
    test("splitting keeps the translation on the first half", () => {
        const editor = new Editor([text("một hai", "one two"), text("ba", "three")]).select("hai");

        editor.split();
        expect(editor.blocks).toBe("p:một /one two p:hai/- p:ba/three");
    });

    test("Enter at the start leaves it on the text", () => {
        const editor = new Editor([text("một hai", "one two")]).select("một");

        editor.split();
        expect(editor.blocks).toBe("p:một hai/one two");
    });

    test("joining joins both languages", () => {
        const editor = new Editor([text("một", "one"), text("ba", "three")]);

        editor.dispatch(editor.state.tr.join(5));
        expect(editor.blocks).toBe("p:mộtba/one three");
    });

    test("emptying the English keeps the Vietnamese", () => {
        const editor = new Editor([text("một", "one"), text("hai", "two")], "en");

        editor.delete(1, 4);
        expect(editor.blocks).toBe("p:một/- p:hai/two");
    });

    test("typing over one selected English text keeps its Vietnamese", () => {
        const editor = new Editor([text("một", "one")], "en").cursor(2);

        expect(editor.press("a", false, true)).toBe(true);
        editor.dispatch(editor.state.tr.insertText("two"));
        expect(editor.blocks).toBe("p:một/two");
    });

    test("a cube after emptied English does not replace the Vietnamese", () => {
        const editor = new Editor([text("một", "one"), text("hai", "two")], "en");

        editor.delete(1, 4);
        editor.cursor(1).run(insertAfter(cubeNode("t-c1")));
        expect(editor.blocks).toBe("p:một/- grid(t-c1) p:hai/two");
    });

    test.each(["Backspace", "Delete"])("%s in emptied English only moves on", (key) => {
        const editor = new Editor([text("một", "one"), text("hai", "two"), text("ba", "three")], "en");

        editor.delete(6, 9);
        expect(editor.cursor(6).press(key)).toBe(true);
        expect(editor.blocks).toBe("p:một/one p:hai/- p:ba/three");
    });

    test("joining text without English keeps both parts for its readers", () => {
        const editor = new Editor([text("một", "one"), text("hai", null)]);

        editor.dispatch(editor.state.tr.join(5));
        expect(editor.blocks).toBe("p:mộthai/one hai");
    });

    test("splitting and joining again changes nothing", () => {
        const editor = new Editor([text("một hai", "one two")]).select("hai");

        editor.split();
        editor.dispatch(editor.state.tr.join(6));
        expect(editor.blocks).toBe("p:một hai/one two");
    });

    test("emptying the Vietnamese deletes the block", () => {
        const editor = new Editor([text("một", "one"), text("hai", "two")]);

        editor.delete(1, 4);
        expect(editor.blocks).toBe("p:hai/two");
    });

    test("text without English is found in either language", () => {
        const blocks = [text("chào", null), text("một", "one"), text("OK", null)];

        expect(nextUntranslated(new Editor(blocks, "en").state).count).toBe(1);
        expect(nextUntranslated(new Editor(blocks, "vi").state).count).toBe(1);
    });
});

describe("blocks", () => {
    test("move up and down, but not past the ends", () => {
        const editor = new Editor([text("a", "x"), text("b", "y"), text("c", "z")]).select("b");

        editor.run(move(1));
        expect(editor.blocks).toBe("p:a/x p:c/z p:b/y");
        editor.run(move(-1));
        editor.run(move(-1));
        expect(editor.blocks).toBe("p:b/y p:a/x p:c/z");
        expect(editor.run(move(-1))).toBe(false);
    });

    test("change their style, also out of a list", () => {
        const editor = new Editor([text("a", "x")]).select("a");

        editor.run(setStyle("h3"));
        expect(editor.blocks).toBe("h3:a/x");
        expect(styleOf(editor.state)).toBe("h3");
        editor.run(toggleList("ordered_list"));
        editor.run(setListStart(4));
        expect(editor.blocks).toBe("ol4(a/x)");
        editor.run(toggleList("bullet_list"));
        expect(editor.blocks).toBe("ul(a/x)");
        editor.run(setStyle("note"));
        expect(editor.blocks).toBe("note:a/x");
    });

    test("a box is put on, changed for another and taken off", () => {
        const editor = new Editor([text("a", "x")]).select("a");

        editor.run(toggleBox("moves"));
        expect(editor.blocks).toBe("moves:a/x");
        editor.run(toggleBox("note"));
        expect(editor.blocks).toBe("note:a/x");
        editor.run(toggleBox("note"));
        expect(editor.blocks).toBe("p:a/x");
    });

    test("a line of text becomes an item without its typed number", () => {
        const step = (vi: string, en: string): LessonBlock => ({ type: "paragraph", look: null, ...words(vi, en) });
        const editor = new Editor([step("3. một", "3. one"), step("4. hai", "4. two")]).select("3. một");

        editor.state = editor.state.apply(editor.state.tr.setSelection(new AllSelection(editor.state.doc)));
        editor.run(toggleList("ordered_list"));

        expect(blocksOf("vi", editor.state.doc)).toEqual([
            { type: "list", ordered: true, start: 3, items: [words("một", "one"), words("hai", "two")] },
        ]);
    });

    test("a copy keeps its translation", () => {
        const editor = new Editor([text("t", "u")]);

        editor.run(duplicate(0));
        expect(editor.blocks).toBe("p:t/u p:t/u");
    });

    test("bold takes the word at the cursor, or what is typed next at its end", () => {
        const editor = new Editor([text("ab cd", null)]);
        const runs = () => runsOf(editor.state.doc.firstChild!);

        editor.state = editor.state.apply(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 2)));
        editor.run(toggleBold);
        expect(runs()).toEqual([{ text: "ab", bold: true }, { text: " cd" }]);
        editor.run(toggleBold);
        expect(runs()).toEqual([{ text: "ab cd" }]);

        editor.state = editor.state.apply(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 6)));
        editor.run(toggleBold);
        expect(runs()).toEqual([{ text: "ab cd" }]);
        expect(editor.state.storedMarks).toHaveLength(1);
    });

    test("marks are set and cleared", () => {
        const editor = new Editor([text("ab cd", null)]).select("cd", true);

        editor.run(setMark("link", { href: "https://a.b" }));
        editor.run(setMark("color", { color: "#ff0000" }));
        editor.run(toggleBold);

        const runs = () => runsOf(editor.state.doc.firstChild!);

        expect(runs()).toEqual([{ text: "ab " }, { text: "cd", bold: true, color: "#ff0000", href: "https://a.b" }]);
        editor.run(clearFormat);
        expect(runs()).toEqual([{ text: "ab cd" }]);
    });
});

describe("lists", () => {
    test("go two levels deep", () => {
        const editor = new Editor([numbered()]).select("b");

        editor.run(indent);
        expect(editor.blocks).toBe("ol1(a/x[b/y],c/z)");
        expect(editor.run(indent)).toBe(false);
        editor.run(outdent);
        expect(editor.blocks).toBe("ol1(a/x,b/y,c/z)");
    });

    test("Tab stays in the list where an item cannot go deeper", () => {
        const editor = new Editor([numbered()]).select("a");

        expect(editor.press("Tab")).toBe(true);
        expect(editor.blocks).toBe("ol1(a/x,b/y,c/z)");
    });

    test("an item does not join an inner list of the other kind", () => {
        const mixed: LessonBlock = {
            type: "list",
            ordered: true,
            start: 1,
            items: [{ ...words("a", "x"), children: { ordered: false, items: [words("b", "y")] } }, words("c", "z")],
        };

        const editor = new Editor([mixed]).select("c");

        expect(editor.run(indent)).toBe(false);
        expect(editor.select("a").run(indent)).toBe(false);
    });

    test("continue the numbers of the list before", () => {
        const editor = new Editor([numbered(), text("t", "u"), numbered()]);
        const end = TextSelection.create(editor.state.doc, editor.state.doc.content.size - 3);

        editor.dispatch(editor.state.tr.setSelection(end));
        editor.run(continueList);
        expect(editor.blocks).toBe("ol1(a/x,b/y,c/z) p:t/u ol4(a/x,b/y,c/z)");
    });
});

describe("cubes", () => {
    test("a copy gets its own id and stays selected through moves", () => {
        const editor = new Editor([grid("q-1", "q-2"), text("t", "u")]);

        editor.run(duplicate(1));
        expect(editor.blocks).toBe("grid(q-1,t-c1,q-2) p:t/u");
        editor.run(splitGrid(2));
        expect(editor.blocks).toBe("grid(q-1) grid(t-c1,q-2) p:t/u");
        editor.run(joinGrid(editor.state.selection.from));
        expect(editor.blocks).toBe("grid(q-1,t-c1,q-2) p:t/u");
        editor.run(move(1));
        editor.run(move(1));
        expect(editor.blocks).toBe("grid(q-1,q-2) grid(t-c1) p:t/u");
        editor.run(move(-1));
        expect(editor.blocks).toBe("grid(t-c1) grid(q-1,q-2) p:t/u");
        expect(editor.selectedCube).toBe("t-c1");
    });

    test("a cube of another lesson gets an id of this one", () => {
        const editor = new Editor([text("t", "u")]);

        editor.run(insertAfter(cubeNode("t-c7"), 0));
        editor.run(insertAfter(cubeNode("other-f2")));
        expect(editor.blocks).toBe("p:t/u grid(t-c7,t-c8)");
    });

    test("Shift and Enter writes below a cube instead of over it", () => {
        const editor = new Editor([grid("q-1")]);

        editor.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 1)));
        editor.press("Enter", true);
        expect(editor.blocks).toBe("grid(q-1)");
        expect(editor.state.doc.childCount).toBe(2);
    });

    test("lessons with long or accented names do not share ids", () => {
        const long = "khac/mot-bai-hoc-co-cai-ten-rat-dai-de-thu-";
        const paths = ["fb", "fb/c", `${long}a`, `${long}b`, "fb/tổng", "fb/tong"];

        expect(new Set(paths.map(cubePrefixOf)).size).toBe(paths.length);
        expect(cubePrefixOf("fb")).toBe("fb-c");
    });

    test("deleting the only cube deletes its row", () => {
        const editor = new Editor([grid("q-1"), grid("q-2")]);

        editor.run(remove(1));
        expect(editor.blocks).toBe("grid(q-2)");
    });
});
