<script lang="ts">
    import Icon from "./Icon.svelte";
    import { t } from "./i18n.svelte.ts";
    import { href, route } from "./router.svelte.ts";
    import { nav, accentOf } from "./site.ts";
    import type { NavNode } from "./content/types.ts";

    const LINKS = [
        { path: "practice", label: "navPractice" },
        { path: "favourites", label: "navFavourites" },
    ] as const;

    let openPath = $state<string | null>(null);
    let root = $state<HTMLElement>();

    const section = $derived(route.path.split("/")[0]);

    $effect(() => {
        void route.path;
        openPath = null;
    });

    /** A menu lists a section's pages with the pages under them indented, in reading order. */
    function flatten(node: NavNode, depth = 0): { node: NavNode; depth: number }[] {
        return node.children.flatMap((child) => [{ node: child, depth }, ...flatten(child, depth + 1)]);
    }

    function onFocusOut(event: FocusEvent): void {
        const group = event.currentTarget as HTMLElement;

        if (!group.contains(event.relatedTarget as Node | null)) {
            openPath = null;
        }
    }

    function onKeydown(event: KeyboardEvent): void {
        if (event.key !== "Escape") {
            return;
        }

        const toggle = root?.querySelector<HTMLElement>('[aria-expanded="true"]');

        if (toggle?.parentElement?.contains(document.activeElement)) {
            toggle.focus();
        }

        openPath = null;
    }

    // Hovering opens a menu without the focus in it, so the key is heard on the whole page.
    $effect(() => {
        if (!openPath) {
            return;
        }

        addEventListener("keydown", onKeydown);

        return () => removeEventListener("keydown", onKeydown);
    });

    /** A mouse already opened the menu by hovering, so its click must not close it again. */
    function toggle(event: MouseEvent, path: string): void {
        const closes = openPath === path && (event as PointerEvent).pointerType !== "mouse";

        openPath = closes ? null : path;
    }

    const hoverOpen = (event: PointerEvent, path: string | null) => {
        if (event.pointerType === "mouse") {
            openPath = path;
        }
    };
</script>

<nav class="sections" bind:this={root} aria-label={t("sidebarLabel")}>
    <ul>
        {#each nav() as node (node.path)}
            <li
                style:--accent={accentOf(node.path)}
                onpointerenter={(event) => hoverOpen(event, node.children.length ? node.path : null)}
                onpointerleave={(event) => hoverOpen(event, null)}
                onfocusout={onFocusOut}
            >
                <a
                    href={href(node.path)}
                    class={{ current: section === node.path }}
                    aria-current={route.path === node.path ? "page" : undefined}
                >
                    {node.title}
                </a>

                {#if node.children.length}
                    <button
                        type="button"
                        class="toggle"
                        aria-expanded={openPath === node.path}
                        aria-label={node.title}
                        onclick={(event) => toggle(event, node.path)}
                    >
                        <Icon name="chevron" size={14} />
                    </button>

                    <ul class={["menu", { open: openPath === node.path }]}>
                        {#each flatten(node) as { node: child, depth } (child.path)}
                            <li style:--depth={depth}>
                                <a
                                    href={href(child.path)}
                                    aria-current={route.path === child.path ? "page" : undefined}
                                >
                                    {child.title}
                                </a>
                            </li>
                        {/each}
                    </ul>
                {/if}
            </li>
        {/each}

        {#each LINKS as { path, label }}
            <li style:--accent="var(--ink)">
                <a
                    href={href(path)}
                    class={{ current: route.path === path }}
                    aria-current={route.path === path ? "page" : undefined}
                >
                    {t(label)}
                </a>
            </li>
        {/each}
    </ul>
</nav>

<style lang="scss">
    @use "mixins" as *;

    $folded: scale(0.96) translateY(-4px);

    .sections {
        align-self: stretch;
        margin-left: 8px;

        > ul {
            display: flex;
            align-items: stretch;
            height: 100%;
        }
    }

    ul {
        margin: 0;
        padding: 0;
        list-style: none;
    }

    .sections > ul > li {
        position: relative;
        display: flex;
        align-items: stretch;

        > a {
            display: inline-flex;
            align-items: center;
            padding: 0 6px 0 12px;
            color: var(--muted);
            font-size: var(--size-control);
            font-weight: 600;
            text-decoration: none;
            white-space: nowrap;

            // The wider toggle for a finger takes its room from here.
            @include touch {
                padding: 0 0 0 8px;
            }

            // Links with no menu have no toggle, so they keep the room it would take.
            &:last-child {
                padding-right: 12px;
            }

            &.current {
                box-shadow: inset 0 -2px 0 var(--accent);
                color: var(--ink);
            }
        }
    }

    .toggle {
        display: inline-grid;
        place-items: center;
        width: 24px;
        padding: 0;

        @include touch {
            width: 34px;
        }

        border: 0;
        background: none;
        color: var(--muted);
        cursor: pointer;
        transition: color 0.15s;

        :global(svg) {
            transition: transform 0.15s var(--ease);
        }

        &[aria-expanded="true"] :global(svg) {
            transform: rotate(180deg);
        }
    }

    @include hover-capable {
        .sections > ul > li > a:hover,
        .toggle:hover {
            color: var(--ink);
        }
    }

    .menu {
        position: absolute;
        top: 100%;
        left: 0;
        z-index: 1;
        display: none;
        min-width: 230px;
        transform-origin: top left;

        @include floating-menu;
        @include away($folded, 4px);

        // Lies over the menu beside it, which may still be on its way out.
        &.open {
            z-index: 2;
            display: grid;

            @include here;
        }

        @starting-style {
            &.open {
                opacity: 0;
                transform: $folded;
                filter: blur(4px);
            }
        }
    }

    .menu a {
        @include menu-item;
        padding-left: calc(12px + var(--depth, 0) * 14px);
        text-decoration: none;

        &[aria-current="page"] {
            box-shadow: inset 3px 0 0 var(--accent);
            background: var(--wash);
            font-weight: 600;
        }
    }

    @include compact {
        .sections {
            display: none;
        }
    }
</style>
