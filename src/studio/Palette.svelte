<script lang="ts">
    import { HUES, RECOMMENDED, hueOf, isReadable, shade, type Hue } from "../lib/content/palette.ts";
    import { say, type StudioKey } from "./messages.ts";
    import Swatches from "./Swatches.svelte";

    interface Props {
        /** Name of a hue, a colour of the writer's own, or nothing. */
        value: string | undefined;
        /** What it means to choose no colour here. */
        none: StudioKey;
        onpick: (color: string | undefined) => void;
    }

    let { value, none, onpick }: Props = $props();

    const OTHERS = (Object.keys(HUES) as Hue[]).filter((hue) => !RECOMMENDED.includes(hue));

    /** Stands for every colour, beside the empty circle that stands for none. */
    const WHEEL = `conic-gradient(${(["red", "amber", "green", "sky", "purple", "red"] as const).map(shade).join()})`;

    let isUnreadable = $state(false);

    const hue = $derived(value ? hueOf(value) : undefined);
    const own = $derived(value && !hue ? value : undefined);

    function pickOwn(color: string): void {
        isUnreadable = !isReadable(color);

        if (!isUnreadable) {
            onpick(color);
        }
    }
</script>

<div class="palette">
    <p>{say("recommended")}</p>
    <Swatches hues={RECOMMENDED} value={hue} {onpick} />
    <p>{say("moreColors")}</p>
    <Swatches hues={OTHERS} value={hue} {onpick} />
    <label class="item">
        <span class="swatch" style:--hue={shade(own) ?? WHEEL}></span>
        {say("ownColor")}
        <input
            type="color"
            value={own ?? HUES[hue ?? "blue"]}
            onchange={({ currentTarget }) => pickOwn(currentTarget.value)}
        />
    </label>
    {#if isUnreadable}<p class="bad" role="alert">{say("unreadable")}</p>{/if}
    <button type="button" class="item" aria-pressed={!value} onclick={() => onpick(undefined)}>
        <span class="swatch empty"></span>{say(none)}
    </button>
</div>

<style lang="scss">
    @use "mixins" as *;

    .palette {
        width: 236px;

        @include touch {
            width: 292px;
        }
    }

    p {
        margin: 0;
        padding: 8px 10px 4px;
        color: var(--muted);
        font-size: var(--size-small);
        line-height: 1.4;

        &.bad {
            color: var(--bad);
        }
    }

    .swatch {
        flex: none;
        width: 20px;
        height: 20px;
        padding: 0;
        border-radius: 50%;
        background: var(--hue);

        &.empty {
            border: 1px dashed var(--line-strong);
        }
    }

    label {
        position: relative;
    }

    // Covers its row unseen, so the whole row opens the browser's own colour picker.
    input {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        opacity: 0;
        cursor: pointer;
    }

    label:has(:focus-visible) {
        outline: 3px solid color-mix(in srgb, var(--link) 80%, transparent);
    }
</style>
