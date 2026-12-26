<script lang="ts">
    import { untrack } from "svelte";
    import { i18n } from "../lib/i18n.svelte.ts";
    import { hasVietnamese } from "../lib/text.ts";
    import GrowingField from "./GrowingField.svelte";
    import { MAX_TITLE } from "./draft.ts";
    import { say } from "./messages.ts";

    interface Props {
        title: string;
        enTitle: string;
        onchange: (title: string) => void;
        onentitle: (title: string) => void;
    }

    let { title, enTitle, onchange, onentitle }: Props = $props();

    /** The words as typed, since the cube keeps them without the space a next word needs. */
    let typed = $state(untrack(() => title));

    const needsEnglish = $derived(i18n.locale === "en" && !enTitle && hasVietnamese(title));

    function type(text: string): void {
        typed = text;
        onchange(text);
    }

    // Undo changes the cube from outside, while typing here only trims it.
    $effect(() => {
        const next = title;

        untrack(() => {
            if (typed.trim() !== next.trim()) {
                typed = next;
            }
        });
    });
</script>

<label>
    <span class={{ bad: needsEnglish }}>{say("cubeTitle")}</span>
    {#if i18n.locale === "vi"}
        <GrowingField maxlength={MAX_TITLE} bind:value={() => typed, type} />
    {:else}
        <GrowingField maxlength={MAX_TITLE} placeholder={title} bind:value={() => enTitle, onentitle} />
    {/if}
</label>

<style lang="scss">
    @use "studio" as *;

    label {
        @include beside;
    }
</style>
