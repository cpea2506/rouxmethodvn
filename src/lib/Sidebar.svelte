<script lang="ts">
    import LearnedCount from "./LearnedCount.svelte";
    import { t } from "./i18n.svelte.ts";
    import { href, route } from "./router.svelte.ts";
    import { nav, accentOf } from "./site.ts";
    import { Swipe } from "./swipe.svelte.ts";
    import type { NavNode } from "./content/types.ts";

    interface Props {
        isOpen: boolean;
        /** Whether a wide window shows the list beside the page. */
        isBeside: boolean;
        onNavigate: () => void;
        onClose: () => void;
    }

    let { isOpen, isBeside, onNavigate, onClose }: Props = $props();

    const FOOTER_LINKS = [
        { path: "practice", label: "navPractice" },
        { path: "favourites", label: "navFavourites" },
        { path: "contact", label: "navContact" },
    ] as const;

    const swipe = new Swipe("x", -1, () => onClose());

    function onPointerDown(event: PointerEvent): void {
        if (isOpen && event.pointerType !== "mouse") {
            swipe.start(event);
        }
    }

    const contains = (node: NavNode, path: string): boolean =>
        node.path === path || node.children.some((child) => contains(child, path));
</script>

{#snippet branch(node: NavNode, depth: number)}
    <li>
        <a
            href={href(node.path)}
            class={{ current: route.path === node.path, top: depth === 0 }}
            style:--depth={depth}
            aria-current={route.path === node.path ? "page" : undefined}
            onclick={onNavigate}
        >
            <span class="name">{node.title}</span>
            <LearnedCount {node} />
        </a>
        {#if node.children.length && contains(node, route.path)}
            <ul>
                {#each node.children as child}{@render branch(child, depth + 1)}{/each}
            </ul>
        {/if}
    </li>
{/snippet}

<aside
    class={{ open: isOpen, beside: isBeside, dragging: swipe.isDragging }}
    style:transform={swipe.transform}
    aria-label={t("sidebarLabel")}
    onpointerdown={onPointerDown}
    onpointermove={(event) => swipe.move(event)}
    onpointerup={(event) => swipe.end(event)}
    onpointercancel={(event) => swipe.end(event)}
>
    <ul class="root">
        {#each nav() as node}
            <li class="group" style:--accent={accentOf(node.path)}>
                <ul>{@render branch(node, 0)}</ul>
            </li>
        {/each}
    </ul>
    {#each FOOTER_LINKS as { path, label }}
        <a
            class="footer-link"
            href={href(path)}
            aria-current={route.path === path ? "page" : undefined}
            onclick={onNavigate}
        >
            {t(label)}
        </a>
    {/each}
</aside>

<style lang="scss">
    @use "mixins" as *;

    aside {
        display: none;
        padding: 20px 12px 32px 20px;
        overflow-y: auto;
        overscroll-behavior: contain;
    }

    ul {
        margin: 0;
        padding: 0;
        list-style: none;
    }

    .group {
        margin-bottom: 4px;

        ul ul {
            @include lesson-rail;
        }
    }

    a {
        @include lesson-link;
    }

    .footer-link {
        margin-top: 8px;
        padding-left: 22px;
        font-weight: 600;
    }

    @include above($wide) {
        .beside {
            position: sticky;
            top: var(--topbar);
            display: block;
            max-height: calc(100dvh - var(--topbar));
            padding: 40px 0 32px;
        }
    }

    @include compact {
        aside {
            display: block;
            z-index: 20;

            @include drawer;
        }
    }
</style>
