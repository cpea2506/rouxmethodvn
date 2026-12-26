<script lang="ts">
    import { scrollY } from "svelte/reactivity/window";
    import Brand from "./Brand.svelte";
    import Icon from "./Icon.svelte";
    import Preferences from "./Preferences.svelte";
    import SectionNav from "./SectionNav.svelte";
    import { t } from "./i18n.svelte.ts";
    import { href } from "./router.svelte.ts";

    interface Props {
        onSearch: () => void;
        onMenu: () => void;
        isMenuOpen: boolean;
        /** Name of the site. */
        name: string;
    }

    let { onSearch, onMenu, isMenuOpen, name }: Props = $props();

    const words = $derived(name.split(" "));

    let menu = $state<HTMLButtonElement>();
    /** Decides on the hairline, which has nothing to part until the page slides under the bar. */
    const isScrolled = $derived((scrollY.current ?? 0) > 0);

    /** Puts the focus back on the button after the menu it opened is gone. */
    export const focusMenu = (): void => menu?.focus();
</script>

<header class={["topbar", { scrolled: isScrolled }]}>
    <button
        bind:this={menu}
        type="button"
        class="icon-button menu"
        onclick={onMenu}
        aria-expanded={isMenuOpen}
        aria-label={isMenuOpen ? t("closeMenu") : t("openMenu")}
    >
        <Icon name={isMenuOpen ? "close" : "menu"} />
    </button>

    <Brand href={href("")} label={t("homeLabel", { name })}>
        <!-- A small screen drops the words in the middle. -->
        <span class="name">
            {words[0]}
            {#if words.length > 2}<span class="long">{words.slice(1, -1).join(" ")}</span>{/if}
            {#if words.length > 1}<span class="muted">{words.at(-1)}</span>{/if}
        </span>
    </Brand>

    <SectionNav />

    <div class="actions">
        <button
            type="button"
            class="search"
            onclick={onSearch}
            aria-label={t("searchButtonLabel")}
            data-tip={t("searchButtonLabel")}
        >
            <Icon name="search" size={18} />
            <span class="label">{t("searchButton")}</span>
            <kbd>Ctrl K</kbd>
        </button>

        <Preferences />
    </div>
</header>

<style lang="scss">
    @use "mixins" as *;

    .topbar {
        position: sticky;
        top: 0;
        z-index: 30;
        display: flex;
        align-items: center;
        gap: 16px;
        height: var(--topbar);
        padding: 0 20px;
        border-bottom: 1px solid transparent;
        transition: border-color 0.2s;

        @include material(var(--bg), 72%, 20px);

        &.scrolled {
            border-bottom-color: var(--line);
        }
    }

    .menu {
        display: none;
    }

    .actions {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-left: auto;
    }

    .search {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        height: 40px;
        padding: 0 10px 0 12px;
        border: 0;
        border-radius: var(--radius);
        background: var(--wash);
        color: var(--muted);
        cursor: pointer;

        @include pressable;

        @include touch {
            height: 44px;
        }
    }

    @include hover-capable {
        .search:hover {
            background: var(--line);
            color: var(--ink);
        }
    }

    kbd {
        padding: 1px 6px;
        border: 1px solid var(--line);
        border-radius: var(--radius-small);
        font: 500 var(--size-tiny) var(--font-mono);
    }

    @media (prefers-contrast: more) {
        .topbar {
            border-bottom-color: var(--ink);
        }
    }

    // The links need the room the search label would take, so the search shrinks to an icon.
    @include below(1400px) {
        .label,
        kbd {
            display: none;
        }

        .search {
            width: 40px;
            padding: 0;
            justify-content: center;

            @include touch {
                width: 44px;
            }
        }
    }

    @include compact {
        .menu {
            display: inline-grid;
        }
    }

    // The name loses words before it loses the menu or the controls, which a phone needs more.
    @include below(480px) {
        .muted {
            display: none;
        }
    }

    @include below(460px) {
        .long {
            display: none;
        }
    }

    @include below(340px) {
        .name {
            display: none;
        }
    }

    @include below(430px) {
        .topbar {
            gap: 8px;
            padding: 0 10px;
        }

        .actions {
            gap: 2px;
        }
    }
</style>
