<script lang="ts">
    import { t } from "./i18n.svelte.ts";
    import { learned } from "./reader-marks.svelte.ts";
    import { learnableIdsOf } from "./site.ts";
    import type { NavNode } from "./content/types.ts";

    interface Props {
        /** Lesson whose cases count, together with those of the lessons right under it. */
        node: NavNode;
    }

    let { node }: Props = $props();

    const ids = $derived([node, ...node.children].flatMap(({ path }) => learnableIdsOf(path)));
    const progress = $derived({ done: learned.count(ids), total: ids.length });
</script>

{#if progress.total}
    <span data-tip={t("learnedProgress", progress)}>{progress.done}/{progress.total}</span>
{/if}

<style lang="scss">
    span {
        flex: none;
        color: var(--muted);
        font: 500 var(--size-tiny) var(--font-mono);
    }
</style>
