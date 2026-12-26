<script module lang="ts">
    export interface OutlineItem {
        id: string;
        title: string;
        level: number;
    }
</script>

<script lang="ts">
    interface Props {
        items: OutlineItem[];
        /** Id of the part being read or written. */
        active: string;
        /** Address of a part, for a page whose parts have one. */
        hrefOf?: (id: string) => string;
        onopen?: (id: string) => void;
    }

    let { items, active, hrefOf, onopen }: Props = $props();
</script>

<ul>
    {#each items as { id, title, level } (id)}
        <li>
            <svelte:element
                this={hrefOf ? "a" : "button"}
                href={hrefOf?.(id)}
                type={hrefOf ? undefined : "button"}
                role={hrefOf ? "link" : "button"}
                class={["part", { active: id === active, nested: level === 3 }]}
                aria-current={id === active ? "location" : undefined}
                onclick={onopen && (() => onopen(id))}
            >
                {title}
            </svelte:element>
        </li>
    {/each}
</ul>

<style lang="scss">
    @use "mixins" as *;

    ul {
        margin: 0;
        padding: 0;
        border-left: 1px solid var(--line);
        list-style: none;
    }

    .part {
        display: block;
        width: 100%;
        margin-left: -1px;
        padding: 3px 12px;
        border: 0;
        border-left: 2px solid transparent;
        background: none;
        color: var(--muted);
        font: inherit;
        font-size: var(--size-small);
        line-height: 1.4;
        text-align: left;
        text-decoration: none;
        overflow-wrap: anywhere;
        cursor: pointer;

        @include touch {
            padding-block: 12px;
        }

        &.nested {
            padding-left: 24px;
        }

        &.active {
            border-left-color: var(--ink);
            color: var(--ink);
            font-weight: 600;
        }

        @include hover-capable {
            &:hover {
                color: var(--ink);
            }
        }
    }
</style>
