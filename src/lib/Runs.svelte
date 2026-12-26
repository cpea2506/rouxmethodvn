<script lang="ts">
    import { shade } from "./content/palette.ts";
    import type { Run } from "./content/types.ts";
    import { linkTo } from "./router.svelte.ts";

    interface Props {
        runs: Run[];
    }

    let { runs }: Props = $props();

    const NBSP = "\u00a0";

    // Authors aligned columns with tabs, which HTML would otherwise collapse into a single space.
    // A space before a closing bracket is also unbreakable, or the bracket wraps alone on a line.
    function show(text: string, next = ""): string {
        const tail = /^[)\]}]/.test(next) ? text.replace(/\s+$/, NBSP) : text;

        return tail
            .replaceAll("\t", NBSP.repeat(4))
            .replace(/\s+(?=[)\]}])/g, NBSP)
            .replace(/([([{])\s+/g, `$1${NBSP}`);
    }

    const textAt = (index: number) => show(runs[index]?.text ?? "", runs[index + 1]?.text);

    /** Returns the attributes of a link readers can follow, which an unpublished document is not. */
    function linkOf({ href = "" }: Run) {
        const isShown = /^(https?:\/\/|\/(?!\/))/.test(href) && !href.includes("docs.google.com");

        return isShown ? linkTo(href) : undefined;
    }
</script>

<!-- Google Sites underlines every link, so underline without a target is dropped, not copied. -->
<!-- Whitespace inside inline elements is visible text, so keep this block's formatting as is. -->
<!-- prettier-ignore -->
{#snippet piece(run: Run, i: number)}{const link = $derived(linkOf(run))}{#if link}<a {...link} class={{ bold: run.bold, italic: run.italic }}>{textAt(i)}</a>{:else if run.bold || run.italic || shade(run.color)}<span class={{ bold: run.bold, italic: run.italic }} style:color={shade(run.color)}>{textAt(i)}</span>{:else}{textAt(i)}{/if}{/snippet}

<!-- prettier-ignore -->
{#each runs as run, i}{#if run.mark}<svelte:element this={run.mark === "added" ? "ins" : "del"}>{@render piece(run, i)}</svelte:element>{:else}{@render piece(run, i)}{/if}{/each}

<style lang="scss">
    @use "mixins" as *;

    .bold {
        font-weight: 600;
    }
    .italic {
        font-style: italic;
    }
    a {
        @include text-link;
    }
</style>
