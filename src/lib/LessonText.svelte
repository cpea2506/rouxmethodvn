<script lang="ts">
    import { untrack, type Snippet } from "svelte";
    import Figure from "./Figure.svelte";
    import Runs from "./Runs.svelte";
    import { t } from "./i18n.svelte.ts";
    import { href, route } from "./router.svelte.ts";
    import { hasPlace } from "./scroll.ts";
    import { nextEnd } from "./content/parts.ts";
    import { frameOf } from "./content/embeds.ts";
    import { boxStyle } from "./content/palette.ts";
    import { inGrids, present } from "./content/present.ts";
    import type { Page } from "./content/types.ts";

    interface Props {
        page: Page;
        /** Colour of the section the page belongs to. */
        accent: string;
        /** Where a picture is, with its size when that is known before it loads. */
        pictureOf: (file: string) => { src: string; width?: number; height?: number } | undefined;
        /** Returns the address of one cube, when it is not on the page shown. */
        addressOf?: (id: string) => string;
        /** Whether all of the page is there, which a long one takes a moment for. */
        isWhole?: boolean;
        top?: Snippet;
        /** What stands between the title and the text. */
        intro?: Snippet;
        bottom?: Snippet;
        /** Whether the page leads somewhere even without a text of its own. */
        hasMore?: boolean;
    }

    let {
        page,
        accent,
        pictureOf,
        addressOf = (id) => href(page.path, id),
        isWhole = $bindable(false),
        top,
        intro,
        bottom,
        hasMore = false,
    }: Props = $props();

    const isEmpty = $derived(page.blocks.length === 0);

    const blocks = $derived(inGrids(present(page)));

    const isServer = typeof HTMLElement === "undefined";
    // A place further down only exists once everything above it does.
    const hasMoved = !isServer && Boolean(document.documentElement.dataset.first) && scrollY > 0;
    const isDirect = hasMoved || hasPlace();
    let end = $state(untrack(() => nextEnd(blocks)));
    const shown = $derived(isDirect || route.anchor ? blocks : blocks.slice(0, end));

    $effect(() => {
        isWhole = shown.length === blocks.length;

        if (isWhole) {
            return;
        }

        // A timer lets the browser answer a tap or a scroll between two steps.
        const timer = setTimeout(() => (end = nextEnd(blocks, end)));

        return () => clearTimeout(timer);
    });
</script>

<article class={{ growing: !isWhole }} style:--accent={accent}>
    {@render top?.()}

    <h1 id="page-title" tabindex="-1">{page.banner || page.title}</h1>

    {@render intro?.()}

    {#if isEmpty && !hasMore}
        <p class="empty">{t("emptyPage")}</p>
    {/if}

    {#each shown as block}
        {#if block.type === "heading"}
            <svelte:element this={`h${block.level}`} id={block.id}>
                <Runs runs={block.runs} />
            </svelte:element>
        {:else if block.type === "paragraph"}
            <p><Runs runs={block.runs} /></p>
        {:else if block.type === "label"}
            <p class="label"><Runs runs={block.runs} /></p>
        {:else if block.type === "result"}
            <p class="result" style={boxStyle(block.color)}><Runs runs={block.runs} /></p>
        {:else if block.type === "moves" || block.type === "note"}
            <div class={block.type} style={boxStyle(block.color)}>
                {#each block.lines as line}<div><Runs runs={line} /></div>{/each}
            </div>
        {:else if block.type === "outline"}
            <svelte:element this={block.ordered ? "ol" : "ul"} start={block.start}>
                {#each block.items as item}
                    <li>
                        <Runs runs={item.runs} />
                        {#if "children" in item}
                            <svelte:element this={item.children.ordered ? "ol" : "ul"}>
                                {#each item.children.items as child}<li><Runs runs={child} /></li>{/each}
                            </svelte:element>
                        {/if}
                    </li>
                {/each}
            </svelte:element>
        {:else if block.type === "list"}
            <svelte:element this={block.ordered ? "ol" : "ul"} start={block.start}>
                {#each block.items as item}<li><Runs runs={item} /></li>{/each}
            </svelte:element>
        {:else if block.type === "image"}
            <img
                class={["photo", block.size, block.mark]}
                {...pictureOf(block.file)}
                alt={block.alt ?? ""}
                loading="lazy"
            />
        {:else if block.type === "embed"}
            {const frame = $derived(frameOf(block.src))}
            <iframe title={page.title} {...frame} class={[frame.class, block.mark]} loading="lazy" allowfullscreen
            ></iframe>
        {:else if block.type === "gallery"}
            <div class={["gallery", { alone: block.figures.length === 1 }]}>
                {#each block.figures as figure (figure.id)}
                    <Figure {figure} address={addressOf(figure.id)} />
                {/each}
            </div>
        {/if}
    {/each}

    {#if isWhole || isServer}{@render bottom?.()}{/if}
</article>

<style lang="scss">
    @use "mixins" as *;
    @use "page" as *;

    // Fast and small, since readers change pages many times a day.
    article {
        animation: enter 0.2s var(--ease);

        @include calm {
            animation-name: fade;
        }

        // The page a reader lands on is already there when the site starts.
        :global(:root[data-first]) & {
            animation: none;
        }
    }
    // Keeps the end of the site out of sight, which would otherwise be pushed down.
    .growing {
        min-height: 200vh;
    }
    @keyframes enter {
        from {
            opacity: 0;
            transform: translateY(4px);
        }
    }
    article {
        --measure: 48rem;
        min-width: 0;
        font-size: var(--size-lead);
        line-height: 1.75;

        // Reading text keeps a comfortable line, while the case grids use the whole column.
        > :is(h1, h2, h3, h4, p, ul, ol, .moves, .note, .embed, .empty) {
            max-width: var(--measure);
        }
    }
    @include page-text;

    h1 + :global(h2) {
        margin-top: 0;
    }
    .empty {
        padding: 20px;
        border: 1px dashed var(--line-strong);
        border-radius: var(--radius);
        color: var(--muted);
    }
    @include narrow {
        article {
            font-size: 1rem;
        }
    }
</style>
