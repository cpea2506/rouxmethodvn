<script lang="ts">
    import Icon from "./Icon.svelte";
    import Outline from "./Outline.svelte";
    import { t } from "./i18n.svelte.ts";
    import { watchParts } from "./reading.ts";
    import { href, route } from "./router.svelte.ts";
    import { outlineOf } from "./site.ts";
    import type { Page } from "./content/types.ts";

    interface Props {
        page: Page;
    }

    let { page }: Props = $props();

    let menu = $state<HTMLDivElement>();
    let activeId = $state("");
    let isOpen = $state(false);

    const headings = $derived(outlineOf(page));

    // Only an open menu needs the place, which saves a phone the work while it scrolls.
    $effect(() => {
        if (isOpen) {
            return watchParts(
                headings.map(({ id }) => id),
                (id) => (activeId = id),
            );
        }
    });
</script>

{#if headings.length > 1}
    <div class="parts">
        <button type="button" popovertarget="parts">
            {t("onThisPage")}
            <Icon name="chevron" size={16} />
        </button>
        <div
            id="parts"
            class="menu"
            popover="auto"
            bind:this={menu}
            onbeforetoggle={(event) => (isOpen = event.newState === "open")}
        >
            <Outline
                items={headings}
                active={activeId}
                hrefOf={(id) => href(route.path, id)}
                onopen={() => menu?.hidePopover()}
            />
        </div>
    </div>
{/if}

<style lang="scss">
    @use "mixins" as *;

    // A second bar under the first one, so the text never runs behind a lone button.
    .parts {
        position: sticky;
        top: var(--topbar);
        z-index: 5;
        display: none;
        margin: -20px -16px 20px;
        padding: 4px 16px;

        @include material(var(--bg), 82%, 20px);

        @include below($parts) {
            display: block;
        }
    }

    button {
        display: inline-flex;
        gap: 6px;
        align-items: center;
        min-height: 44px;
        padding: 0;
        border: 0;
        background: none;
        color: var(--muted);
        font-size: var(--size-control);
        font-weight: 600;
        cursor: pointer;
        anchor-name: --parts;

        @include pressable;

        @include hover-capable {
            &:hover {
                color: var(--ink);
            }
        }
    }

    .menu {
        position-anchor: --parts;

        @include beside-button;

        max-height: min(70dvh, 560px);
        padding: 12px;
    }
</style>
