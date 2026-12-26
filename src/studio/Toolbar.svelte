<script lang="ts">
    import Icon, { type IconName } from "../lib/Icon.svelte";
    import type { Command } from "prosemirror-state";
    import type { Snippet } from "svelte";
    import type { LessonLink } from "./lessons.ts";
    import { shade } from "../lib/content/palette.ts";
    import ColorMenu from "./ColorMenu.svelte";
    import LinkForm from "./LinkForm.svelte";
    import Menu from "./Menu.svelte";
    import {
        BOXES,
        STYLES,
        boxOf,
        clearFormat,
        continueList,
        hasMark,
        indent,
        kindOf,
        listOf,
        markAttr,
        outdent,
        setListStart,
        setMark,
        setStyle,
        styleOf,
        toggleBold,
        toggleBox,
        toggleItalic,
        toggleList,
        type Style,
    } from "./commands.ts";
    import type { LessonEditor } from "./editor.svelte.ts";
    import { say, type StudioKey } from "./messages.ts";
    import { stepBack, stepForward } from "./plugins.ts";

    interface Props {
        editor: LessonEditor;
        lessons: LessonLink[];
        oncube: () => void;
        onpicture: () => void;
        embedMenu: Snippet<[close: () => void]>;
    }

    let { editor, lessons, oncube, onpicture, embedMenu }: Props = $props();

    /** Widths of the bar, in pixels, from which it can show more without a second row. */
    const ROOM = { full: 740, lists: 850, words: 1000 };

    const LEVELS = [
        ["indent", indent],
        ["outdent", outdent],
    ] as const;

    let width = $state(0);

    const hasLists = $derived(width >= ROOM.lists);
    const hasWords = $derived(width >= ROOM.words);

    /** The text to tell the look of, which is none until the writer is somewhere in it. */
    const text = $derived(editor.hasCursor ? editor.state : undefined);
    const can = (command: Command): boolean => Boolean(text) && editor.can(command);

    const style = $derived(text && styleOf(text));
    const box = $derived(BOXES.find((each) => each === style));
    const kind = $derived(style && kindOf(style));
    const list = $derived(text && listOf(text));
    const canStyle = $derived(can(setStyle("text")));
    const canColor = $derived(Boolean(box) || can(setMark("color", { color: "" })));
    const canLink = $derived(can(setMark("link", { href: "" })));
    const isOrdered = $derived(list?.node.type.name === "ordered_list");
    /** Only a numbered list of its own can start at another number. */
    const canCount = $derived(isOrdered && !list?.isInner);
    const color = $derived(text && ((markAttr(text, "color")?.color as string | undefined) ?? boxOf(text)?.color));
    /** What is selected as a whole, so its tool can show where the writer is. */
    const selected = $derived(editor.current?.node.type.name);
    const href = $derived(text && (markAttr(text, "link")?.href as string | undefined));

    const styleName = (name: Style): string => say(`style-${name}` as StudioKey);

    /** Digit that sets a kind of text or a box together with Ctrl and Alt. */
    const DIGITS: Partial<Record<Style, number>> = { text: 0, h2: 1, h3: 2, h4: 3, moves: 4, result: 5, note: 6 };

    const boxLabel = (name: Style): string => `${styleName(name)} (Ctrl + Alt + ${DIGITS[name]})`;

    const hold = (event: MouseEvent) => event.preventDefault();
</script>

{#snippet action(name: IconName, key: StudioKey, command: Command, isActive = false, isOff = !can(command))}
    <button
        type="button"
        class={["icon-button", { active: isActive }]}
        disabled={isOff}
        aria-pressed={isActive}
        aria-label={say(key)}
        data-tip={say(key)}
        onmousedown={hold}
        onclick={() => editor.run(command)}
    >
        <Icon {name} />
    </button>
{/snippet}

<div
    class={["toolbar", { dense: width < ROOM.full }]}
    role="toolbar"
    aria-label={say("format")}
    bind:clientWidth={width}
>
    <div class="group">
        {@render action("undo", "undo", stepBack, false, !editor.can(stepBack))}
        {@render action("redo", "redo", stepForward, false, !editor.can(stepForward))}
    </div>

    <div class="kinds">
        <Menu
            label={say("style")}
            caption={kind ? styleName(kind) : say(canStyle ? "mixed" : "style")}
            disabled={!canStyle}
        >
            {#snippet children(close)}
                {#each STYLES as name}
                    <button
                        type="button"
                        class="item"
                        aria-pressed={kind === name}
                        onclick={() => {
                            editor.run(setStyle(name));
                            close();
                        }}
                    >
                        <span class={["sample", name]}>{styleName(name)}</span>
                        {#if name in DIGITS}<kbd>Ctrl Alt {DIGITS[name]}</kbd>{/if}
                    </button>
                {/each}
                <hr />
                <button
                    type="button"
                    class="item"
                    disabled={!editor.can(clearFormat)}
                    onclick={() => {
                        editor.run(clearFormat);
                        close();
                    }}
                >
                    <Icon name="clear" size={18} />{say("clear")}
                </button>
            {/snippet}
        </Menu>
    </div>

    <div class="group" role="group" aria-label={say("box")}>
        {#each BOXES as name}
            <button
                type="button"
                class={["icon-button", { active: box === name }]}
                disabled={!can(toggleBox(name))}
                aria-pressed={box === name}
                aria-label={boxLabel(name)}
                data-tip={boxLabel(name)}
                onmousedown={hold}
                onclick={() => editor.run(toggleBox(name))}
            >
                <Icon {name} />
            </button>
        {/each}
    </div>

    <div class="group">
        {@render action("bold", "bold", toggleBold, Boolean(text && hasMark(text, "strong")))}
        {@render action("italic", "italic", toggleItalic, Boolean(text && hasMark(text, "em")))}
        <Menu label={say("color")} icon="color" fill={shade(color)} disabled={!canColor}>
            {#snippet children(close)}<ColorMenu {editor} {close} />{/snippet}
        </Menu>
        <Menu label={say("link")} icon="link" isActive={Boolean(href)} disabled={!canLink}>
            {#snippet children(close)}
                <LinkForm
                    {href}
                    {lessons}
                    onapply={(next) => {
                        editor.run(setMark("link", next ? { href: next } : undefined));
                        close();
                    }}
                />
            {/snippet}
        </Menu>
    </div>

    <div class="group">
        {@render action("bullets", "bullets", toggleList("bullet_list"), list?.node.type.name === "bullet_list")}
        {@render action("numbers", "numbers", toggleList("ordered_list"), isOrdered)}
        {#if hasLists}
            {@render action("outdent", "outdent", outdent)}
            {@render action("indent", "indent", indent)}
        {/if}
        {#if hasLists ? canCount : list}<Menu label={say(hasLists ? "startAt" : "listOptions")} icon="chevron" isNarrow>
                {#snippet children(close)}
                    {#each hasLists ? [] : LEVELS as [name, command]}
                        <button
                            type="button"
                            class="item"
                            disabled={!editor.can(command)}
                            onclick={() => {
                                editor.run(command);
                                close();
                            }}
                        >
                            <Icon {name} size={18} />{say(name)}
                        </button>
                    {/each}
                    {#if canCount}<div class="form">
                            <label>
                                <span>{say("startAt")}</span>
                                <input
                                    type="number"
                                    min="1"
                                    value={list?.node.attrs.order ?? 1}
                                    oninput={({ currentTarget: { valueAsNumber } }) =>
                                        valueAsNumber >= 1 &&
                                        editor.run(setListStart(Math.floor(valueAsNumber)), false)}
                                />
                            </label>
                            <button
                                type="button"
                                class="chip"
                                disabled={!editor.can(continueList)}
                                onclick={() => {
                                    editor.run(continueList);
                                    close();
                                }}
                            >
                                {say("continueList")}
                            </button>
                        </div>{/if}
                {/snippet}
            </Menu>{/if}
    </div>

    <div class="group inserts" role="group" aria-label={say("insert")}>
        {#each [["cube", "cube", oncube], ["picture", "image", onpicture]] as const as [name, type, onadd]}
            <button
                type="button"
                class={["icon-button", { worded: hasWords, here: selected === type }]}
                aria-label={say(name)}
                data-tip={say(name)}
                onmousedown={hold}
                onclick={onadd}
            >
                <Icon {name} />{hasWords ? say(name) : ""}
            </button>
        {/each}
        <Menu
            label={say("embed")}
            icon="embed"
            isHere={selected === "embed"}
            word={hasWords ? say("embedShort") : undefined}
        >
            {#snippet children(close)}{@render embedMenu(close)}{/snippet}
        </Menu>
    </div>
</div>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    .toolbar {
        display: flex;
        flex-wrap: wrap;
        --gap: 17px;
        --size: 36px;
        gap: 4px var(--gap);
        align-items: center;

        &.dense {
            --gap: 9px;
            --size: 34px;
        }

        @include touch {
            &,
            &.dense {
                --size: 44px;
            }
        }
    }

    // Closer together on a small laptop, which keeps the bar on one row there.
    @include below(1400px) {
        .toolbar {
            margin-inline: -8px;
        }

        .kinds.kinds :global(> button) {
            width: 118px;
        }
    }

    // One row that slides on a small screen, where four rows would cover a third of the text.
    @include below($panel) {
        .toolbar {
            flex-wrap: nowrap;
            margin-inline: -10px;
            padding-inline: 10px;
            overflow-x: auto;
            scrollbar-width: none;

            > * {
                flex: none;
            }
        }
    }

    .group {
        display: flex;
        gap: 2px;
        align-items: center;
    }

    // A line between the groups tells what belongs together, which space alone did not.
    .group + .group,
    .kinds + .group,
    .group + .kinds {
        position: relative;

        &::before {
            content: "";
            position: absolute;
            top: 8px;
            bottom: 8px;
            left: calc(var(--gap) / -2);
            width: 1px;
            background: var(--line);
        }
    }

    // Marked global to reach the buttons that open a menu, which another component draws.
    .group :global(> .icon-button) {
        width: var(--size);
        height: var(--size);
    }

    .group :global(> .icon-button.worded) {
        display: inline-flex;
        gap: 6px;
        width: auto;
        padding-inline: 10px;
        font-size: var(--size-control);
    }

    // Softer than a tool that is on, since pressing it adds another one and takes nothing off.
    .group :global(> .icon-button.here) {
        background: var(--wash);
    }

    // What is added stands apart at the far end, so both ends of the bar are easy to find.
    .inserts {
        margin-left: auto;
    }

    // Belongs to the list button before it, so it stands closer and thinner than a tool of its own.
    .group :global(> .icon-button.narrow) {
        width: 22px;
        margin-left: -4px;

        @include touch {
            width: 32px;
        }
    }

    .group :global(> .icon-button.active) {
        background: var(--ink);
        color: var(--bg);
    }

    input {
        @include field;
    }

    // As wide as its longest name, so the buttons beside it stay where they are.
    .kinds :global(> button) {
        width: 128px;
    }

    // Each kind of text is shown the way it looks in the lesson, only smaller.
    .sample {
        flex: 1;

        &.h2 {
            font-size: var(--size-title);
            font-weight: 600;
        }

        &.h3 {
            font-size: var(--size-title);
            font-weight: 600;
        }

        &.h4 {
            font-weight: 600;
        }

        &.label {
            color: var(--muted);
            font-size: var(--size-small);
            font-weight: 600;
        }
    }

    kbd {
        margin-left: 24px;
        color: var(--muted);
        font: var(--size-tiny) var(--font-mono);

        [aria-pressed="true"] > & {
            color: inherit;
        }

        @include touch {
            display: none;
        }
    }

    hr {
        margin: 6px 12px;
        border: 0;
        border-top: 1px solid var(--line);
    }

    label {
        @include labelled;
    }

    .chip {
        @include chip;
    }

    .buttons {
        display: flex;
        gap: 6px;
    }
</style>
