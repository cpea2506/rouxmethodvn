<script lang="ts">
    import Runs from "../lib/Runs.svelte";
    import type { Locale } from "../lib/types.ts";
    import { markedRuns } from "./marks.ts";

    interface Props {
        changes: { locale?: Locale | undefined; before: string; after: string }[];
    }

    let { changes }: Props = $props();
</script>

<ul>
    {#each changes as { locale, before, after }}
        <li>
            {#if locale}<span class="locale">{locale}</span>{/if}
            <span class="words">
                <Runs runs={markedRuns([{ text: before }], [{ text: after }])} />
            </span>
        </li>
    {/each}
</ul>

<style lang="scss">
    ul {
        display: grid;
        gap: 12px;
        margin: 0;
        padding: 0;
        list-style: none;

        &:empty {
            display: none;
        }
    }

    li {
        display: flex;
        gap: 10px;
        align-items: baseline;
        line-height: 1.5;
    }

    .locale {
        flex: none;
        color: var(--muted);
        font: var(--size-tiny) var(--font-mono);
        text-transform: uppercase;
    }

    .words {
        min-width: 0;
        overflow-wrap: anywhere;
        white-space: pre-line;
    }
</style>
