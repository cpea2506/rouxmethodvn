<script lang="ts">
    import { untrack } from "svelte";
    import Palette from "./Palette.svelte";
    import { boxOf, markAttr, setBoxColor, setMark } from "./commands.ts";
    import type { LessonEditor } from "./editor.svelte.ts";
    import { say } from "./messages.ts";

    interface Props {
        editor: LessonEditor;
        close: () => void;
    }

    let { editor, close }: Props = $props();

    const PLACES = ["text", "box"] as const;

    const box = $derived(boxOf(editor.state));
    /** Selected text is what a colour is for, while a cursor alone in a box means the box. */
    let place = $state<(typeof PLACES)[number]>(untrack(() => (box && editor.state.selection.empty ? "box" : "text")));

    const value = $derived(
        place === "box" ? box?.color : (markAttr(editor.state, "color")?.color as string | undefined),
    );

    function pick(color: string | undefined): void {
        editor.run(place === "box" ? setBoxColor(color) : setMark("color", color ? { color } : undefined));
        close();
    }
</script>

{#if box}
    <div class="places" role="group" aria-label={say("colorOf")}>
        {#each PLACES as each}
            <button
                type="button"
                class={{ active: place === each }}
                aria-pressed={place === each}
                onclick={() => (place = each)}
            >
                {say(each === "box" ? "box" : "letters")}
            </button>
        {/each}
    </div>
{/if}
<Palette {value} none={place === "box" ? "usualColor" : "noColor"} onpick={pick} />

<style lang="scss">
    @use "mixins" as *;

    .places {
        margin: 4px;

        @include segments;
    }
</style>
