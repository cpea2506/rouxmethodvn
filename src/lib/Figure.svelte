<script lang="ts">
    import CubeView from "./CubeView.svelte";
    import Icon from "./Icon.svelte";
    import Runs from "./Runs.svelte";
    import { playedAlg } from "./content/algtext.ts";
    import type { FigureAlg, FigureData } from "./content/types.ts";
    import { favourites, learned } from "./reader-marks.svelte.ts";
    import { lookOf } from "./cube/snapshot.ts";
    import { sizeOf } from "./cube/model.ts";
    import { isMove, parseAlg } from "./cube/notation.ts";
    import { plainText } from "./site.ts";
    import { t } from "./i18n.svelte.ts";

    interface Props {
        figure: FigureData;
        /** Address of this cube alone, for sharing it. */
        address?: string;
    }

    interface Token {
        text: string;
        /** Position among the moves of the algorithm, or -1 for annotations such as "/COLL". */
        move: number;
    }

    interface Line {
        tokens: Token[];
        /** Place of the first written move in what the cube plays, or -1 when they do not match. */
        offset: number;
    }

    const COPIED_MS = 1400;
    const FILLS = { favourite: "currentColor", learned: "var(--ok)" } as const;

    let { figure, address }: Props = $props();

    let selected = $state(0);
    let isCopied = $state(false);
    let activeIndex = $state(-1);
    let cube = $state<{ seek: (movesDone: number) => void }>();

    const caption = $derived(plainText(figure.title));
    const current = $derived(figure.algs[selected] ?? figure.algs[0]);
    // Both languages share this object, so a cube keeps its place when the language changes.
    const snapshot = $derived(figure.cube);
    const look = $derived(lookOf({ cube: snapshot, still: figure.still }));
    const size = $derived(sizeOf(look.initial));
    const hasAlgs = $derived(figure.algs.length > 0);
    const hasCaption = $derived(hasAlgs || figure.title.length > 0 || Boolean(figure.scramble));

    const marks = $derived([
        {
            kind: "favourite",
            isOn: favourites.has(figure.id),
            label: favourites.has(figure.id) ? t("unmarkFavourite") : t("markFavourite"),
            toggle: () => favourites.toggle(figure.id),
        },
        {
            kind: "learned",
            isOn: learned.has(figure.id),
            label: learned.has(figure.id) ? t("unmarkLearned") : t("markLearned"),
            toggle: () => learned.toggle(figure.id),
        },
    ] as const);
    const label = $derived(caption || figure.id);

    const isStepped = $derived(Boolean(figure.steps) && figure.algs.length > 1);
    const played = $derived(isStepped ? playedAlg(figure.algs, true) : (current?.alg ?? ""));

    function lengthOf(alg: string): number {
        try {
            return parseAlg(alg, size).length;
        } catch {
            return -1;
        }
    }

    function lineOf({ text, alg }: Pick<FigureAlg, "text" | "alg">, before = 0): Line {
        let move = 0;

        const tokens = text
            .replace(/(\.{3}|…)/g, " $1")
            .split(/\s+/)
            .filter(Boolean)
            .map((token) => ({ text: token, move: isMove(token, size) ? move++ : -1 }));

        // The cube may start with a setup turn that the written algorithm leaves out, so the
        // written moves are matched against the end of the played sequence.
        const skipped = lengthOf(alg) - move;

        // A still picture has no moves to jump to.
        return { tokens, offset: move && skipped >= 0 && !figure.still ? before + skipped : -1 };
    }

    const lines = $derived(
        isStepped
            ? figure.algs.map((alg, i) => lineOf(alg, lengthOf(playedAlg(figure.algs.slice(0, i), true))))
            : current
              ? [lineOf(current)]
              : [],
    );

    const isLinked = $derived(lines.length > 0 && lines.every(({ offset }) => offset >= 0));

    /** Arrow keys move between variants, like the options of a radio group. */
    function onChoiceKeydown(event: KeyboardEvent): void {
        const step =
            event.key === "ArrowRight" || event.key === "ArrowDown"
                ? 1
                : event.key === "ArrowLeft" || event.key === "ArrowUp"
                  ? -1
                  : 0;

        if (!step) {
            return;
        }

        event.preventDefault();
        selected = (selected + step + figure.algs.length) % figure.algs.length;
        const group = event.currentTarget as HTMLElement;

        (group.children[selected] as HTMLElement | undefined)?.focus();
    }

    let copyTimer: ReturnType<typeof setTimeout>;

    async function copy(): Promise<void> {
        if (!current) {
            return;
        }

        try {
            await navigator.clipboard.writeText(
                isStepped ? figure.algs.map(({ text }) => text).join("\n") : current.text,
            );
        } catch {
            // The browser refused, and a button that stays the same says so.
            return;
        }

        navigator.vibrate?.(10);
        isCopied = true;
        clearTimeout(copyTimer);
        copyTimer = setTimeout(() => (isCopied = false), COPIED_MS);
    }
</script>

{#snippet moves({ tokens, offset }: Line)}
    {#each tokens as token}
        {#if offset >= 0 && token.move >= 0}
            <button
                type="button"
                class={["move", { active: activeIndex === token.move + offset }]}
                aria-current={activeIndex === token.move + offset}
                onclick={() => cube?.seek(token.move + offset + 1)}
            >
                {token.text}
            </button>
        {:else}
            <span class={["move", { extra: token.move < 0 && tokens.some(({ move }) => move >= 0) }]}>
                {token.text}
            </span>
        {/if}{" "}
    {/each}
{/snippet}

<figure id={figure.id} class={["figure", figure.mark]}>
    {#if hasCaption}
        <figcaption>
            {#if figure.title.length}
                <p class="title">
                    {#if address && !figure.title.some((run) => run.href)}
                        <a href={address} data-tip={t("cubeAddress")}><Runs runs={figure.title} /></a>
                    {:else}
                        <Runs runs={figure.title} />
                    {/if}
                </p>
            {/if}

            <div class="bar">
                {#if figure.algs.length > 1 && !isStepped}
                    <div
                        class="choices"
                        role="radiogroup"
                        aria-label={t("algChoice", { n: "" })}
                        tabindex="-1"
                        onkeydown={onChoiceKeydown}
                    >
                        {#each figure.algs as alg, i}
                            <button
                                type="button"
                                role="radio"
                                aria-checked={i === selected}
                                tabindex={i === selected ? 0 : -1}
                                class={{ active: i === selected, recommended: alg.recommended }}
                                data-tip={alg.recommended ? t("recommended") : t("algChoice", { n: i + 1 })}
                                onclick={() => (selected = i)}
                            >
                                {i + 1}
                            </button>
                        {/each}
                    </div>
                {/if}

                <div class="tools">
                    {#if current}
                        <button
                            type="button"
                            class="icon-button"
                            onclick={copy}
                            aria-label={isCopied ? t("copied") : t("copyAlg")}
                            data-tip={isCopied ? t("copied") : t("copyAlg")}
                        >
                            <Icon name={isCopied ? "check" : "copy"} />
                        </button>
                    {/if}
                    {#if hasAlgs}
                        {#each marks as { kind, isOn, label: action, toggle } (kind)}
                            <button
                                type="button"
                                class={["icon-button", isOn ? kind : "open"]}
                                aria-pressed={isOn}
                                onclick={toggle}
                                aria-label={action}
                                data-tip={action}
                            >
                                <Icon name={kind} fill={isOn ? FILLS[kind] : undefined} />
                            </button>
                        {/each}
                    {/if}
                </div>
            </div>

            <div class="written">
                <!-- Variants share one grid cell so the card keeps the height of the longest. -->
                {#if isStepped}
                    <ol class="steps">
                        {#each lines as line}
                            <li class="alg mono">{@render moves(line)}</li>
                        {/each}
                    </ol>
                {:else}
                    <div class="slot">
                        {#each figure.algs as alg, i}
                            {#if i === selected && lines[0]}
                                <p class="alg mono">{@render moves(lines[0])}</p>
                            {:else}
                                <p class="alg mono ghost" aria-hidden="true">{alg.text}</p>
                            {/if}
                        {/each}
                    </div>
                {/if}

                {#if figure.scramble}
                    <p class="scramble">
                        <span>Scramble:</span> <span class="mono">{figure.scramble}</span>
                    </p>
                {/if}
            </div>
        </figcaption>
    {/if}

    <div class="stage">
        {#key figure.still}
            <CubeView
                bind:this={cube}
                bind:activeIndex
                alg={played}
                {...look}
                {label}
                size="card"
                showMoves={!isLinked}
            />
        {/key}
    </div>
</figure>

<style lang="scss">
    @use "mixins" as *;

    // Names, choices, moves and cubes each share a row with the cards beside them.
    .figure {
        display: grid;
        grid-template-rows: subgrid;
        grid-row: span 4;
        align-items: start;
        justify-items: center;
        gap: 0;
        margin: 0;
        padding: 20px 0 40px;
        border-top: 1px solid var(--line);
        text-align: center;
    }

    figcaption {
        display: grid;
        grid-template-rows: subgrid;
        grid-row: 1 / 4;
        gap: 0;
        width: 100%;
    }

    // Without a width, a cube without moves would be as small as its only button.
    .stage {
        grid-row: 4;
        width: min(100%, 240px);
    }

    .title {
        grid-row: 1;
        margin: 0 0 8px;
        color: var(--muted);
        font-size: var(--size-control);
        font-weight: 600;

        a {
            text-decoration: none;

            @include hover-capable {
                &:hover {
                    color: var(--ink);
                }
            }
        }
    }

    .bar {
        grid-row: 2;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
        margin-bottom: 6px;
    }

    .choices {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 4px;

        button {
            min-width: 30px;
            height: 30px;
            border: 1px solid var(--line-strong);
            border-radius: var(--radius-small);
            background: none;
            color: var(--muted);
            font-family: var(--font-mono);
            font-size: var(--size-small);
            cursor: pointer;

            @include pressable;

            @include touch {
                min-width: 44px;
                height: 44px;
            }

            &.recommended {
                border-width: 2px;
                font-weight: 700;
                color: var(--ink);
            }

            &.active {
                background: var(--ink);
                border-color: var(--ink);
                color: var(--bg);
            }

            @include hover-capable {
                &:not(.active):hover {
                    color: var(--ink);
                    background: var(--wash);
                }
            }
        }
    }

    .tools {
        display: flex;
        gap: 4px;

        .open {
            color: var(--muted);
        }

        // The lines take the colour of the page, so the tick shows on its filled disc.
        .learned {
            color: var(--bg);
        }
    }

    .written {
        grid-row: 3;
        margin-bottom: 12px;
    }

    .slot {
        display: grid;

        > .alg {
            grid-area: 1 / 1;
        }
    }

    // Numbers hang beside the moves, so every step starts at one edge of the centred card.
    .steps {
        display: inline-block;
        margin: 0;
        padding: 0 0 0 2em;
        text-align: left;

        li {
            padding: 0;
        }

        li::marker {
            color: var(--muted);
            font-size: 0.7em;
        }
    }

    .alg {
        margin: 0;
        font-size: var(--size-title);
        font-weight: 600;
        line-height: 1.7;
        letter-spacing: 0.01em;
        overflow-wrap: anywhere;

        &.ghost {
            visibility: hidden;
        }
    }

    .move {
        display: inline-block;
        padding: 0 4px;
        margin: 0 -1px;
        border: 0;
        border-radius: var(--radius-small);
        background: none;
        color: inherit;
        font: inherit;
        letter-spacing: inherit;
        cursor: default;
        transition:
            background-color 0.15s,
            color 0.15s;
    }

    button.move {
        min-width: 24px;
        cursor: pointer;

        @include pressable;
    }

    .move.extra {
        color: var(--muted);
        font-size: 0.8em;
        font-weight: 400;
    }

    .move.active {
        background: var(--ink);
        color: var(--bg);
    }

    @include hover-capable {
        button.move:not(.active):hover {
            background: var(--line);
        }
    }

    @include touch {
        button.move {
            padding: 4px 6px;
        }

        // Keeps the cube clear of the larger view buttons.
        .stage {
            width: min(100%, 264px);
        }
    }

    @include below(560px) {
        .stage {
            width: min(100%, 264px);
        }

        .alg {
            font-size: var(--size-title);
        }
    }

    .scramble {
        margin: 0;
        font-size: var(--size-small);
        color: var(--muted);
        overflow-wrap: anywhere;
    }
</style>
