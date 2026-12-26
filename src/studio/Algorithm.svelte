<script lang="ts">
    import { tick, untrack } from "svelte";
    import Icon from "../lib/Icon.svelte";
    import { parseAlgText } from "../lib/content/algtext.ts";
    import { isMove, parseAlg } from "../lib/cube/notation.ts";
    import GrowingField from "./GrowingField.svelte";
    import { MAX_ALG, UNDRAWN, mainAlg, tidyAlg, unsolvedAlgs, type CubeDraft, type DraftAlg } from "./draft.ts";
    import { say } from "./messages.ts";

    interface Props {
        draft: CubeDraft;
        onchange: (changes: Partial<CubeDraft>) => void;
    }

    let { draft, onchange }: Props = $props();

    interface Row extends DraftAlg {
        key: number;
    }

    let section = $state<HTMLElement>();
    let nextKey = 0;
    const rowOf = (alg: DraftAlg): Row => ({ ...alg, key: nextKey++ });
    const EMPTY: DraftAlg = { text: "", alg: "", recommended: false };

    /** The lines as typed, which may hold a mistake while the cube keeps the last good ones. */
    let rows = $state<Row[]>(untrack(() => (draft.algs.length ? draft.algs.map(rowOf) : [rowOf(EMPTY)])));

    const movesOf = (text: string): string | undefined => (text ? parseAlgText(text, draft.size)?.alg : "");

    const wrongMove = (text: string): string | undefined =>
        movesOf(tidyAlg(text)) === undefined
            ? (tidyAlg(text)
                  .split(/[\s()[\]]+/)
                  .find((token) => token && !isMove(token, draft.size)) ?? tidyAlg(text))
            : undefined;

    const wrong = $derived(rows.map(({ text }) => wrongMove(text)).find(Boolean));
    const moveCount = $derived(parseAlg(mainAlg(draft), draft.size).length);
    const unsolved = $derived(draft.scramble && moveCount ? unsolvedAlgs(draft) : []);

    function send(): void {
        if (rows.some(({ text }) => wrongMove(text))) {
            return;
        }

        onchange({
            algs: $state
                .snapshot(rows)
                .filter(({ text }) => tidyAlg(text))
                .map(({ text, alg, recommended }) => ({ text: tidyAlg(text), alg, recommended })),
        });
    }

    function type(row: Row, text: string): void {
        row.text = text;
        const moves = movesOf(tidyAlg(text));

        if (moves !== undefined) {
            row.alg = moves;
        }

        send();
    }

    /** Adds a line at the end, which can be far below the button, so the cursor goes there. */
    async function add(): Promise<void> {
        rows.push(rowOf(EMPTY));
        await tick();
        [...(section?.querySelectorAll("textarea") ?? [])].at(-1)?.focus();
    }

    function setStartsSolved(startsSolved: boolean): void {
        onchange({
            startsSolved,
            ...(draft.position === null ? {} : UNDRAWN),
        });
    }

    // Undo and other changes from outside replace the lines, while typing here never does.
    $effect(() => {
        const incoming = JSON.stringify(draft.algs);

        untrack(() => {
            const typed = rows
                .filter(({ text }) => tidyAlg(text))
                .map(({ text, alg, recommended }) => ({ text: tidyAlg(text), alg, recommended }));

            const isMine = wrong || JSON.stringify(typed) === incoming;

            if (isMine) {
                return;
            }

            // Lines keep their key, or the field being typed in would be replaced and lose the cursor.
            const next = draft.algs.length ? draft.algs : [EMPTY];

            rows = next.map((alg, i) => ({ ...rowOf(alg), ...(rows[i] ? { key: rows[i].key } : {}) }));
        });
    });
</script>

<section bind:this={section}>
    <div class="head">
        <h2>{say("algorithm")}</h2>
        <button
            type="button"
            class="icon-button"
            disabled={!moveCount}
            aria-label={say("addAlgorithm")}
            data-tip={say("addAlgorithm")}
            onclick={add}
        >
            <Icon name="plus" />
        </button>
    </div>

    {#each rows as row, i (row.key)}
        <div class="row">
            {#if draft.isStepped && rows.length > 1}<span class="number" aria-hidden="true">{i + 1}</span>{/if}
            <GrowingField
                id={i ? undefined : "alg"}
                isAlg
                autocapitalize="off"
                spellcheck="false"
                maxlength={MAX_ALG}
                aria-label={say("algorithmOf", { n: i + 1 })}
                placeholder={i ? undefined : "R U R' U'"}
                aria-invalid={Boolean(wrongMove(row.text))}
                aria-describedby="alg-note"
                bind:value={() => row.text, (text) => type(row, text)}
            />
            {#if rows.length > 1}
                {#if !draft.isStepped}
                    <button
                        type="button"
                        class={["icon-button", "quiet", { best: row.recommended }]}
                        aria-pressed={row.recommended}
                        aria-label={say("best")}
                        data-tip={say("best")}
                        onclick={() => {
                            row.recommended = !row.recommended;
                            send();
                        }}
                    >
                        <Icon name="recommend" />
                    </button>
                {/if}
                <button
                    type="button"
                    class="icon-button quiet"
                    aria-label={say("removeAlgorithm", { n: i + 1 })}
                    data-tip={say("removeAlgorithm", { n: i + 1 })}
                    onclick={() => {
                        rows.splice(i, 1);
                        send();
                    }}
                >
                    <Icon name="close" />
                </button>
            {/if}
        </div>
    {/each}

    {#if draft.algs.length > 1 || (moveCount && !draft.scramble)}
        <div class="checks">
            {#if draft.algs.length > 1}
                <label class="check">
                    <input
                        type="checkbox"
                        bind:checked={() => draft.isStepped, (isStepped) => onchange({ isStepped })}
                    />
                    {say("stepByStep")}
                </label>
            {/if}
            {#if moveCount && !draft.scramble}
                <label class="check">
                    <input type="checkbox" bind:checked={() => draft.startsSolved, setStartsSolved} />
                    {say("startsSolved")}
                </label>
            {/if}
        </div>
    {/if}

    <!-- Last, so a note that comes or goes moves nothing. -->
    <p id="alg-note" class={["note", { bad: wrong }]} role="status">
        {#if wrong}
            {say("unknownMove", { move: wrong })}
        {:else if unsolved.length}
            {draft.isStepped ? say("stepsUnsolved") : say("unsolved", { n: unsolved.join(", ") })}
        {:else if draft.size === 4}
            {say("wideHelp")}
        {/if}
    </p>
</section>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    @include section;

    .row {
        display: flex;
        gap: 2px;
        align-items: center;

        > :global(textarea) {
            flex: 1;
            min-width: 0;
        }

        .icon-button {
            flex: none;
            width: 34px;

            @include touch {
                width: 44px;
            }
        }

        // Shown for the line in use, so a long list reads as moves and not as rows of buttons.
        @include hover-capable {
            &:not(:hover, :focus-within) .quiet:not(.best) {
                opacity: 0;
            }
        }
    }

    .number {
        min-width: 20px;
        color: var(--muted);
        font: 600 var(--size-small) var(--font-mono);
    }

    .best {
        color: var(--accent);

        :global(path) {
            fill: currentColor;
        }
    }

    .checks {
        display: grid;
    }

    .check {
        @include check;
    }
</style>
