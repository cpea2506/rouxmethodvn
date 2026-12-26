<script lang="ts">
    import { hueOf, shade } from "../lib/content/palette.ts";
    import Menu from "./Menu.svelte";
    import Palette from "./Palette.svelte";
    import { say } from "./messages.ts";

    interface Props {
        label: string;
        value: string | undefined;
        onpick: (color: string | undefined) => void;
    }

    let { label, value, onpick }: Props = $props();

    const name = $derived.by(() => {
        const hue = value ? hueOf(value) : undefined;

        if (hue) {
            return say(`hue-${hue}`);
        }

        return say(value ? "ownColor" : "noColor");
    });
</script>

<Menu {label} caption={name} fill={shade(value)}>
    {#snippet children(close)}
        <Palette
            {value}
            none="noColor"
            onpick={(color) => {
                onpick(color);
                close();
            }}
        />
    {/snippet}
</Menu>
