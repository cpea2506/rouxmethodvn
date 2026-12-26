<script lang="ts">
    import { shade, type Hue } from "../lib/content/palette.ts";
    import { say } from "./messages.ts";

    interface Props {
        hues: readonly Hue[];
        value: Hue | undefined;
        /** Returns how a hue is drawn where it is used, which for text depends on the theme. */
        shown?: (hue: Hue) => string | undefined;
        onpick: (hue: Hue) => void;
    }

    let { hues, value, shown = shade, onpick }: Props = $props();
</script>

<div>
    {#each hues as hue}
        <button
            type="button"
            style:--hue={shown(hue)}
            aria-pressed={value === hue}
            aria-label={say(`hue-${hue}`)}
            data-tip={say(`hue-${hue}`)}
            onclick={() => onpick(hue)}
        ></button>
    {/each}
</div>

<style lang="scss">
    @use "mixins" as *;

    div {
        display: grid;
        grid-template-columns: repeat(6, 1fr);
        justify-items: center;
    }

    button {
        width: 36px;
        height: 36px;
        padding: 0;
        border: 6px solid transparent;
        border-radius: 50%;
        background: var(--hue);
        background-clip: padding-box;
        cursor: pointer;

        @include pressable;

        &[aria-pressed="true"] {
            box-shadow: inset 0 0 0 2px var(--ink);
        }

        @include hover-moves(scale(1.12));

        @include touch {
            width: 44px;
            height: 44px;
            border-width: 8px;
        }
    }
</style>
