<script lang="ts">
    import { untrack } from "svelte";
    import { parseAlg } from "../lib/cube/notation.ts";
    import GrowingField from "./GrowingField.svelte";
    import { MAX_ALG, UNDRAWN, tidyAlg, type CubeDraft } from "./draft.ts";
    import { say } from "./messages.ts";

    interface Props {
        draft: CubeDraft;
        onchange: (changes: Partial<CubeDraft>) => void;
    }

    let { draft, onchange }: Props = $props();

    /** The moves as typed, which may hold a mistake while the cube keeps the last good ones. */
    let typed = $state(untrack(() => draft.scramble));

    const isAlg = (text: string): boolean => {
        try {
            return Boolean(parseAlg(text, draft.size));
        } catch {
            return false;
        }
    };

    const isBad = $derived(!isAlg(tidyAlg(typed)));

    function type(text: string): void {
        typed = text;
        const scramble = tidyAlg(text);

        if (!isAlg(scramble) || scramble === draft.scramble) {
            return;
        }

        onchange({
            scramble,
            ...(scramble && draft.position !== null ? UNDRAWN : {}),
        });
    }

    // Undo changes the cube from outside, while typing here never replaces the text.
    $effect(() => {
        const { scramble } = draft;

        untrack(() => {
            if (!isBad && tidyAlg(typed) !== tidyAlg(scramble)) {
                typed = scramble;
            }
        });
    });
</script>

<section>
    <label class="moves">
        <span class={{ bad: isBad }}>{say("scramble")}</span>
        <GrowingField
            isAlg
            maxlength={MAX_ALG}
            autocapitalize="off"
            spellcheck="false"
            aria-invalid={isBad}
            bind:value={() => typed, type}
        />
    </label>
    {#if isBad}
        <p role="status">{say("problemScramble")}</p>
    {:else if draft.scramble}
        <label class="check">
            <input
                type="checkbox"
                bind:checked={() => draft.showsScramble, (showsScramble) => onchange({ showsScramble })}
            />
            {say("showScramble")}
        </label>
    {/if}
</section>

<style lang="scss">
    @use "studio" as *;

    section {
        display: grid;
        gap: 4px;
    }

    .moves {
        @include beside;
    }

    .check {
        @include check;
    }

    // As high as the switch it takes the place of, so the text below stays.
    p {
        display: flex;
        align-items: center;
        min-height: 36px;
        margin: 0;
        color: var(--bad);
        font-size: var(--size-small);
        line-height: 1.4;
    }
</style>
