<script lang="ts">
    import type { Snippet } from "svelte";
    import Icon, { type IconName } from "../lib/Icon.svelte";

    interface Props {
        label: string;
        icon?: IconName;
        /** Words on the button instead of the icon, for a menu that shows what is chosen. */
        caption?: string;
        /** Name beside the icon, where there is room for it. */
        word?: string;
        /** Colour inside the icon or before the words, for a menu that chooses one. */
        fill?: string;
        isActive?: boolean;
        /** Set while something this menu adds is selected. */
        isHere?: boolean;
        /** Set for a menu that adds to the button before it. */
        isNarrow?: boolean;
        disabled?: boolean;
        /** Dragging the button, for the handle that moves a block. */
        ondragstart?: (event: DragEvent) => void;
        ondragend?: () => void;
        children: Snippet<[close: () => void]>;
    }

    let {
        label,
        icon,
        caption,
        word,
        fill,
        isActive = false,
        isHere = false,
        isNarrow = false,
        disabled = false,
        ondragstart,
        ondragend,
        children,
    }: Props = $props();

    const id = $props.id();

    let panel = $state<HTMLDivElement>();
    let isOpen = $state(false);
    /** Counts the openings, so each starts afresh while a closing menu keeps what it shows. */
    let openings = $state(0);

    const close = () => panel?.hidePopover();

    function prepare(event: ToggleEvent): void {
        isOpen = event.newState === "open";

        if (isOpen) {
            openings += 1;
        }
    }

    // The text answers Escape before the browser would, so the menu has to hear it first.
    function onKeydown(event: KeyboardEvent): void {
        if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            close();
        }
    }

    $effect(() => {
        if (!isOpen) {
            return;
        }

        addEventListener("keydown", onKeydown, true);

        return () => removeEventListener("keydown", onKeydown, true);
    });
</script>

<!-- Pressing keeps the focus in the text, so the selection stays visible. -->
<button
    type="button"
    class={[
        caption ? "caption" : "icon-button",
        { active: isActive, open: isOpen, narrow: isNarrow, worded: word, here: isHere },
    ]}
    {disabled}
    draggable={Boolean(ondragstart)}
    aria-label={caption ? `${label}: ${caption}` : label}
    data-tip={label}
    popovertarget={id}
    style:anchor-name={`--${id}`}
    onmousedown={(event) => !ondragstart && event.preventDefault()}
    {ondragstart}
    {ondragend}
>
    {#if caption}{#if fill}<i style:background={fill}></i>{/if}<span>{caption}</span><Icon
            name="chevron"
            size={16}
        />{/if}
    {#if icon}<Icon name={icon} {fill} size={isNarrow ? 16 : 20} />{word}{/if}
</button>
<div {id} popover="auto" class="menu" style:position-anchor={`--${id}`} bind:this={panel} onbeforetoggle={prepare}>
    {#if openings}{#key openings}{@render children(close)}{/key}{/if}
</div>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    .icon-button {
        flex: none;

        &.open {
            background: var(--wash);
        }
    }

    .caption {
        @include chip;
        display: flex;
        gap: 4px;
        align-items: center;
        justify-content: space-between;
        padding-right: 8px;

        :global(svg) {
            flex: none;
            transition: transform 0.15s var(--ease);
        }

        &.open {
            background: var(--wash);

            :global(svg) {
                transform: rotate(180deg);
            }
        }

        i {
            flex: none;
            width: 12px;
            height: 12px;
            margin-right: 4px;
            border-radius: 50%;
        }

        > span {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
    }

    .menu {
        @include beside-button;

        :global(.item) {
            @include menu-item;
        }

        :global(.item[aria-pressed="true"]) {
            background: var(--ink);
            color: var(--bg);
        }

        :global(.form) {
            display: grid;
            gap: 10px;
            width: 280px;
            max-width: 100%;
            padding: 8px;
        }
    }
</style>
