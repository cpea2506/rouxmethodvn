import { closeHistory, undoDepth } from "prosemirror-history";
import type { Node } from "prosemirror-model";
import { EditorState, NodeSelection, TextSelection, type Command } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { i18n, setLocale } from "../lib/i18n.svelte.ts";
import { LOCALES } from "../lib/types.ts";
import type { Locale, Localized } from "../lib/types.ts";
import { TRANSLATED, blockAt, findCube } from "./commands.ts";
import { blocksOf, cubeOf, documentOf } from "./document.ts";
import { draftOf, type CubeDraft } from "./draft.ts";
import { nameHeadings, showBlocks, writtenIn } from "./incoming.ts";
import type { Lesson, SaveResult } from "./lessons.ts";
import { say } from "./messages.ts";
import { focusAlg } from "./panel.svelte.ts";
import { cubeIds, cubePrefixOf, nextId, pluginsOf, writeBelow } from "./plugins.ts";
import { nodes, schema } from "./schema.ts";
import { mergedLesson } from "./shared/merge.ts";
import type { Stored } from "./shared/pages.ts";
import { nodeViews } from "./views.svelte.ts";

/** Longest pause within one step of undo, the same as for text. */
const PAUSE = 500;

type Name = "title" | "banner";

/** The lesson being edited, whose text shows in one language at a time. */
export class LessonEditor {
    path = $state("");
    state = $state.raw<EditorState>(EditorState.create({ schema }));
    view: EditorView | undefined;
    /** Whether the writer has been in the text, since a lesson opens with a cursor nobody sees. */
    hasCursor = $state(false);

    version = "";
    /** The document as it was last saved, in each language it can show. */
    private saved = $state.raw<Node[]>([]);
    private rename = { name: "", at: 0, burst: -1 };

    readonly title = $derived(this.state.doc.attrs.title as Localized<string>);
    readonly banner = $derived(this.state.doc.attrs.banner as Localized<string>);

    readonly color = $derived((this.state.doc.attrs.color as string) || undefined);

    readonly isDirty = $derived(Boolean(this.path) && !this.saved.some((doc) => doc.eq(this.state.doc)));

    mount(target: HTMLElement, props: { onfiles: (files: File[], at?: number) => boolean }) {
        const view: EditorView = new EditorView(target, {
            state: this.state,
            nodeViews,
            attributes: () => ({
                role: "textbox",
                "aria-multiline": "true",
                "aria-label": say("lessonText"),
            }),
            handleDOMEvents: {
                focus: () => {
                    this.hasCursor = true;
                },
            },
            handleKeyDown: (_view, event) => this.typeMoves(event),
            // Typing over a selected block would replace it, which is never what a letter means.
            handleTextInput: () => this.isBlockSelected,
            dispatchTransaction: (tr) => {
                this.state = view.state.apply(tr);
                // Undo can lead back to the other language, which the rest of the page then follows.
                const { locale } = this.state.doc.attrs;

                if (this.path && locale !== i18n.locale) {
                    setLocale(locale);
                }

                view.updateState(this.state);
            },
            handlePaste: (_view, { clipboardData }) => {
                // Word copies text together with a picture of it, and the text is what is meant.
                const hasText = Boolean(clipboardData?.getData("text/plain"));

                if (!hasText && props.onfiles([...(clipboardData?.files ?? [])])) {
                    return true;
                }

                // Pasting goes on in the new line, and not over the selected block.
                if (this.isBlockSelected) {
                    writeBelow(view.state, view.dispatch);
                }

                return false;
            },
            handleDrop: (_view, event, _slice, isMoved): boolean =>
                !isMoved &&
                props.onfiles(
                    [...(event.dataTransfer?.files ?? [])],
                    view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos,
                ),
        });

        this.view = view;

        return () => {
            view.destroy();
            this.view = undefined;
        };
    }

    private get isBlockSelected(): boolean {
        return this.state.selection instanceof NodeSelection;
    }

    /** Sends letters typed on a selected cube to its algorithm. */
    private typeMoves({ key, ctrlKey, metaKey, altKey }: KeyboardEvent): boolean {
        const isLetter = /^[a-z']$/i.test(key) && !ctrlKey && !metaKey && !altKey;

        if (!isLetter || this.current?.node.type !== nodes.cube || !this.isBlockSelected) {
            return false;
        }

        const field = focusAlg();

        field?.setSelectionRange(field.value.length, field.value.length);

        return false;
    }

    open(lesson: Lesson, locale: Locale): void {
        const { path, version, title, banner, color, blocks } = lesson;
        const doc = documentOf(locale, blocks, { title, banner, color });

        this.path = path;
        this.version = version;
        this.hasCursor = this.view?.hasFocus() ?? false;
        this.state = EditorState.create({ doc, plugins: pluginsOf(cubePrefixOf(path), doc) });
        this.view?.updateState(this.state);
        this.remember(doc);
    }

    private remember(doc: Node): void {
        const { locale, title, banner, color } = doc.attrs;
        const blocks = blocksOf(locale, doc);

        // Reading a document drops its empty lines, so the one that was saved is kept as well.
        this.saved = [doc, ...LOCALES.map((each) => documentOf(each, blocks, { title, banner, color }))];
    }

    /** Shows the other language as one more step of the history, so undo reaches past it. */
    switchTo(locale: Locale): void {
        const { state, view } = this;
        const { attrs } = state.doc;

        if (!view || !this.path || locale === attrs.locale) {
            return;
        }

        const { doc } = state;
        const next = documentOf(locale, blocksOf(attrs.locale, doc));

        const tr = closeHistory(state.tr)
            .replaceWith(0, doc.content.size, next.content)
            .setDocAttribute("locale", locale)
            .setMeta(TRANSLATED, true)
            // With nothing to go back to, undo would only change the language.
            .setMeta("addToHistory", undoDepth(state) > 0);

        const cube = state.selection instanceof NodeSelection && state.selection.node.attrs.id;
        const found = cube && findCube(tr.doc, cube);
        const block = Math.min(state.selection.$from.index(0), tr.doc.childCount - 1);
        const at = tr.doc.content.content.slice(0, block).reduce((sum, node) => sum + node.nodeSize, 0);

        tr.setSelection(
            found
                ? NodeSelection.create(tr.doc, found.pos)
                : TextSelection.near(tr.doc.resolve(Math.min(at + 1, tr.doc.content.size))),
        );

        view.dispatch(tr);
        view.dispatch(closeHistory(view.state.tr));
    }

    setName(name: Name, locale: Locale, text: string): void {
        const { view, rename } = this;

        if (!view) {
            return;
        }

        const now = Date.now();
        const isSameBurst = rename.name === name && now - rename.at < PAUSE;

        this.rename = { name, at: now, burst: isSameBurst ? rename.burst : rename.burst - 1 };

        const old = this.state.doc.attrs[name] as Localized<string>;
        // A name nobody has translated is the same in both languages, and has to stay so.
        const isShared = locale === "vi" && old.en === old.vi;

        view.dispatch(
            view.state.tr
                .setDocAttribute(name, { ...old, [locale]: text, ...(isShared ? { en: text } : {}) })
                // The history joins changes of one composition, which a name typed letter by letter is.
                .setMeta("composition", this.rename.burst),
        );
    }

    /** Gives the section a colour of its own, or the usual one back. */
    setColor(color = ""): void {
        const { view } = this;

        view?.dispatch(view.state.tr.setDocAttribute("color", color));
    }

    lesson(): Lesson {
        const { doc } = this.state;
        const { locale, title, banner } = doc.attrs;
        const { path, version, color } = this;

        return { path, version, title, banner, ...(color ? { color } : {}), blocks: blocksOf(locale, doc) };
    }

    /** Remembers what was sent as saved, since typing can go on while the server writes it. */
    sending(): (result: SaveResult) => void {
        const { doc } = this.state;
        const sent = this.lesson();

        return ({ version, content }) => {
            if (content) {
                this.takeIn(doc, sent, content);
            } else {
                this.remember(doc);
            }

            // Comes last, since the next save would undo the changes of others that are not shown here.
            this.version = version;
        };
    }

    /** Shows what was kept, which holds the changes of others, beside what was typed since. */
    private takeIn(sentDoc: Node, sent: Lesson, kept: Stored): void {
        const { view } = this;

        if (!view) {
            return;
        }

        const { doc } = this.state;
        const mine = this.lesson();
        const now = mergedLesson(sent, mine, kept).value;
        const tr = view.state.tr.setMeta("addToHistory", false).setMeta(TRANSLATED, true);

        // Most saves only bring the ids of new headings, which leave the text and the cursor alone.
        if (writtenIn(now) === writtenIn(mine)) {
            nameHeadings(tr, now.blocks);
        } else {
            showBlocks(tr, mine.blocks, now.blocks);
        }

        for (const name of ["title", "banner"] as const) {
            if (LOCALES.some((locale) => now[name][locale].trim() !== mine[name][locale].trim())) {
                tr.setDocAttribute(name, now[name]);
            }
        }

        if (now.color !== mine.color) {
            tr.setDocAttribute("color", now.color ?? "");
        }

        view.dispatch(tr);
        this.remember(documentOf(doc.attrs.locale, kept.blocks, kept));

        // Empty lines are not kept, so the text that was sent has to count as saved with them.
        if (doc.eq(sentDoc)) {
            this.saved = [...this.saved, tr.doc];
        }
    }

    run = (command: Command, focus = true): boolean => {
        const { view } = this;

        if (!view) {
            return false;
        }

        const isDone = command(view.state, view.dispatch, view);

        if (focus) {
            view.focus();
        }

        return isDone;
    };

    can = (command: Command): boolean => command(this.state);

    /** The block the selection is in, which is what the panel shows. */
    readonly current = $derived.by(() => {
        const { doc, selection } = this.state;

        if (selection instanceof NodeSelection) {
            return { node: selection.node, pos: selection.from };
        }

        return blockAt(doc, selection.from);
    });

    /** Returns the closest cube before a place, which a new one there copies its looks from. */
    cubeBefore(at = this.state.selection.to): CubeDraft | undefined {
        let found: Node | undefined;

        this.state.doc.nodesBetween(0, at, (node) => {
            if (node.type === nodes.cube) {
                found = node;
            }

            return node.type === nodes.grid;
        });

        return found && draftOf(cubeOf(found).fields);
    }

    newCubeId = (): string => nextId(cubeIds(this.state.doc), cubePrefixOf(this.path));
}
