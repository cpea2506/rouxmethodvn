<script lang="ts">
    import type { HTMLTextareaAttributes } from "svelte/elements";

    interface Props extends HTMLTextareaAttributes {
        value: string;
        /** Shows the text as an algorithm on a card of the site. */
        isAlg?: boolean;
    }

    let { value = $bindable(), isAlg = false, ...attributes }: Props = $props();

    function onkeydown(event: KeyboardEvent): void {
        if (event.key === "Enter") {
            event.preventDefault();
        }
    }
</script>

<!-- A field of one line that wraps instead of hiding what does not fit. -->
<textarea
    {...attributes}
    class={{ alg: isAlg }}
    rows="1"
    autocomplete="off"
    {onkeydown}
    bind:value={() => value, (text) => (value = text.replace(/\s*\n\s*/g, " "))}></textarea>

<style lang="scss">
    @use "studio" as *;

    textarea {
        @include field;

        display: block;
        padding: 9px 14px;
        line-height: 1.5;
        overflow-wrap: anywhere;
        resize: none;
        // Grows with the text, which a browser that cannot do this scrolls instead.
        field-sizing: content;

        &[aria-invalid="true"] {
            border-color: var(--bad);
        }

        &.alg {
            padding-inline: 10px;
            font-family: var(--font-mono);
            font-weight: 600;
            overflow-wrap: break-word;
        }
    }
</style>
