<script lang="ts">
    import { NodeSelection, type Command } from "prosemirror-state";
    import type { Snippet } from "svelte";
    import Icon, { type IconName } from "../lib/Icon.svelte";
    import InsertMenu from "./InsertMenu.svelte";
    import Menu from "./Menu.svelte";
    import { duplicate, joinGrid, move, remove, splitGrid } from "./commands.ts";
    import type { LessonEditor } from "./editor.svelte.ts";
    import { say, type StudioKey } from "./messages.ts";
    import { nodes } from "./schema.ts";

    interface Props {
        editor: LessonEditor;
        /** The page around the text, which the handle is placed in. */
        page: HTMLElement;
        oncube: (at?: number) => void;
        onpicture: (at?: number) => void;
        embedMenu: Snippet<[close: () => void, at?: number]>;
    }

    let { editor, page, oncube, onpicture, embedMenu }: Props = $props();

    let hovered = $state.raw<HTMLElement>();
    let root = $state<HTMLElement>();
    let box = $state({ top: 0, left: 0 });

    /** The block under the pointer, or the one with the cursor on a screen without a pointer. */
    const target = $derived.by(() => {
        const { doc } = editor.state;
        const { view, current } = editor;
        let found: number | undefined;

        if (view && hovered?.isConnected) {
            doc.descendants((node, pos) => {
                if (found === undefined && view.nodeDOM(pos) === hovered) {
                    found = pos;
                }

                return node.type === nodes.grid;
            });
        }

        const pos = found ?? current?.pos;
        const node = pos === undefined || pos > doc.content.size ? null : doc.nodeAt(pos);

        return node && pos !== undefined ? { node, pos } : undefined;
    });

    const isCube = $derived(target?.node.type === nodes.cube);

    const at = $derived(target?.pos);

    $effect(() => {
        const dom = target && editor.view?.nodeDOM(target.pos);

        if (!target || !(dom instanceof HTMLElement)) {
            return;
        }

        const { isTextblock } = target.node;

        const place = () => {
            const from = page.getBoundingClientRect();
            const to = dom.getBoundingClientRect();
            const { lineHeight, paddingTop } = getComputedStyle(dom);
            const line = Number.parseFloat(lineHeight);
            const isText = isTextblock && !Number.isNaN(line);
            const half = (root?.offsetHeight ?? 0) / 2;
            // A line of text is centred on the handle, while a cube has it on its edge, above the title.
            const middle = isText ? Number.parseFloat(paddingTop) + line / 2 - half : isCube ? -12 : 0;

            box = {
                top: to.top - from.top + middle,
                left: isCube ? to.left - from.left - 8 : 0,
            };
        };

        place();
        const observer = new ResizeObserver(place);

        observer.observe(page);

        return () => observer.disconnect();
    });

    $effect(() => {
        // The handle stays with its block while one of its menus is open.
        const isInUse = () => root?.querySelector(":popover-open");

        const onmove = (event: PointerEvent) => {
            const over = event.target as HTMLElement;

            if (event.pointerType === "touch" || isInUse() || root?.contains(over)) {
                return;
            }

            const cell = over.closest?.<HTMLElement>(".cell");

            if (cell) {
                return void (hovered = cell);
            }

            const blocks = [...(editor.view?.dom.children ?? [])] as HTMLElement[];

            const block = blocks.find((each) => {
                const { top, bottom } = each.getBoundingClientRect();

                return event.clientY >= top && event.clientY <= bottom;
            });

            if (block && !block.classList.contains("gallery")) {
                hovered = block;
            }
        };

        page.addEventListener("pointermove", onmove);

        const onleave = () => {
            if (!isInUse()) {
                hovered = undefined;
            }
        };

        page.addEventListener("pointerleave", onleave);

        return () => {
            page.removeEventListener("pointermove", onmove);
            page.removeEventListener("pointerleave", onleave);
        };
    });

    /** Hands the block to the text editor, which then draws where it will land. */
    function drag(event: DragEvent): void {
        const { view } = editor;

        if (!view || !target || !event.dataTransfer) {
            return;
        }

        const selection = NodeSelection.create(view.state.doc, target.pos);

        view.dispatch(view.state.tr.setSelection(selection));
        const dom = view.nodeDOM(target.pos);

        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", target.node.textContent || " ");

        if (dom instanceof HTMLElement) {
            event.dataTransfer.setDragImage(dom, 0, 0);
        }

        view.dragging = { slice: selection.content(), move: true };
    }

    /** Forgets a block that was let go outside the text, or the next drop would insert it. */
    function endDrag(): void {
        if (editor.view) {
            editor.view.dragging = null;
        }
    }
</script>

{#snippet item(icon: IconName, key: StudioKey, command: Command, close: () => void)}
    <button
        type="button"
        class="item"
        disabled={!editor.can(command)}
        onclick={() => {
            // Runs first, since the command is for the block that the next lines forget.
            editor.run(command);
            close();
            hovered = undefined;
        }}
    >
        <Icon name={icon} size={18} />{say(key)}
    </button>
{/snippet}

{#if target}
    <div class={["handle", { cube: isCube }]} bind:this={root} style:top={`${box.top}px`} style:left={`${box.left}px`}>
        <Menu label={say("addBelow")} icon="plus">
            {#snippet children(close)}
                <InsertMenu
                    {editor}
                    {at}
                    {oncube}
                    {onpicture}
                    {embedMenu}
                    close={() => {
                        close();
                        hovered = undefined;
                    }}
                />
            {/snippet}
        </Menu>
        <Menu label={say("blockMenu")} icon="grip" ondragstart={drag} ondragend={endDrag}>
            {#snippet children(close)}
                {@render item("up", isCube ? "moveEarlier" : "moveUp", move(-1, at), close)}
                {@render item("down", isCube ? "moveLater" : "moveDown", move(1, at), close)}
                {@render item("copy", "duplicate", duplicate(at ?? 0), close)}
                {#if isCube && editor.can(splitGrid(at ?? 0))}
                    {@render item("row", "splitRow", splitGrid(at ?? 0), close)}
                {:else if isCube && editor.can(joinGrid(at ?? 0))}
                    {@render item("row", "joinRow", joinGrid(at ?? 0), close)}
                {/if}
                {@render item("trash", "remove", remove(at ?? 0), close)}
            {/snippet}
        </Menu>
    </div>
{/if}

<style lang="scss">
    @use "mixins" as *;

    .handle {
        position: absolute;
        z-index: 5;
        display: flex;
        color: var(--muted);

        :global(> .icon-button) {
            width: 26px;
            height: 32px;
            border-radius: var(--radius-small);
            color: inherit;

            // Narrow, because both have to fit beside the text of a phone.
            @include touch {
                width: 28px;
                height: 44px;
            }
        }

        :global(> .icon-button[draggable="true"]) {
            cursor: grab;
        }

        // Over a cube the page shows through, so the buttons need a ground of their own.
        &.cube {
            border: 1px solid var(--line);
            border-radius: var(--radius-small);
            background: var(--surface);

            :global(> .icon-button) {
                @include touch {
                    width: 44px;
                }
            }
        }
    }
</style>
