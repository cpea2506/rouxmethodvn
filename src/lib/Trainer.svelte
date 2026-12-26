<script lang="ts">
    import { tick, untrack } from "svelte";
    import CubeView from "./CubeView.svelte";
    import Icon from "./Icon.svelte";
    import LoadFailed from "./LoadFailed.svelte";
    import type { PracticeContent, PracticeSet } from "./content/settings.ts";
    import { said, t } from "./i18n.svelte.ts";
    import { lookOf } from "./cube/snapshot.ts";
    import type { TrainerCase } from "./content/trainer.ts";
    import { readSaved, save } from "./storage.ts";

    interface Props {
        content: PracticeContent;
        titleOf: (path: string) => string;
        load: (set: PracticeSet) => Promise<TrainerCase[]>;
    }

    let { content, titleOf, load }: Props = $props();

    const BEST_KEY = "trainer-best";

    let cases = $state.raw<TrainerCase[]>();
    let hasFailed = $state(false);
    let nextButton = $state<HTMLButtonElement>();
    let options = $state<HTMLDivElement>();
    const storedBest = Number(readSaved(BEST_KEY));

    let current = $state.raw<TrainerCase>();
    let answer = $state("");
    let streak = $state(0);
    let best = $state(Number.isFinite(storedBest) ? storedBest : 0);

    let set = $state.raw<PracticeSet>();

    async function open(next: PracticeSet): Promise<void> {
        set = next;
        streak = 0;
        hasFailed = false;

        try {
            const loaded = await load(next);

            if (set !== next) {
                return;
            }

            cases = loaded;
            current = undefined;
            current = pick();
            answer = "";
        } catch {
            hasFailed = set === next;
        }
    }

    const first = untrack(() => content.sets[0]);

    if (first) {
        void open(first);
    }

    const isAnswered = $derived(answer !== "");
    const isCorrect = $derived(answer === current?.group);

    function pick(): TrainerCase | undefined {
        const others = cases?.filter((each) => each !== current) ?? [];

        return others[Math.floor(Math.random() * others.length)] ?? current;
    }

    // The pressed button is disabled or gone after an answer, which would drop the keyboard focus.
    async function focus(target: () => HTMLElement | null | undefined): Promise<void> {
        await tick();
        target()?.focus({ preventScroll: true });
    }

    function guess(group: string): void {
        if (isAnswered) {
            return;
        }

        answer = group;
        void focus(() => nextButton);

        if (group === current?.group) {
            streak += 1;

            if (streak > best) {
                best = streak;
                save(BEST_KEY, String(best));
            }
        } else {
            streak = 0;
        }
    }

    function next(): void {
        current = pick();
        answer = "";
        void focus(() => options?.querySelector("button"));
    }
</script>

<section class="trainer">
    <h1 id="page-title" tabindex="-1">{said(content.title)}</h1>
    <p class="lead">{said(content.lead)}</p>

    {#if content.sets.length > 1}
        <div class="sets" role="group" aria-label={t("trainerSets")}>
            {#each content.sets as each}
                <button
                    type="button"
                    class={{ active: each === set }}
                    aria-pressed={each === set}
                    onclick={() => open(each)}
                >
                    {titleOf(each.source)}
                </button>
            {/each}
        </div>
    {/if}

    {#if hasFailed}
        <LoadFailed />
    {:else if current && set}
        <div class="board">
            {#key current.figure.id}
                <CubeView {...lookOf(current.figure)} label={t("trainerQuestion")} size="card" />
            {/key}

            <div class="quiz">
                <p class="stats">
                    <span>{t("trainerStreak", { count: streak })}</span>
                    <span>{t("trainerBest", { count: best })}</span>
                </p>
                <h2>{t("trainerQuestion")}</h2>
                <div class="options" bind:this={options} role="group" aria-label={t("trainerQuestion")}>
                    {#each set.groups as group}
                        {const isRight = $derived(isAnswered && group === current.group)}
                        {const isWrong = $derived(isAnswered && group === answer && !isRight)}
                        <button
                            type="button"
                            class={{ right: isRight, wrong: isWrong }}
                            disabled={isAnswered}
                            onclick={() => guess(group)}
                        >
                            {group}
                            {#if isRight || isWrong}<Icon name={isRight ? "check" : "close"} size={14} />{/if}
                        </button>
                    {/each}
                </div>

                <div class="feedback" aria-live="polite">
                    {#if isAnswered}
                        <p class={isCorrect ? "good" : "bad"}>
                            {isCorrect ? t("trainerCorrect") : t("trainerWrong", { answer: current.group })}
                        </p>
                        <button type="button" class="button" bind:this={nextButton} onclick={next}>
                            {t("trainerNext")}
                            <Icon name="arrow-right" size={18} />
                        </button>
                    {/if}
                </div>
            </div>
        </div>
    {:else if cases || !set}
        <p>{t("trainerEmpty")}</p>
    {/if}
</section>

<style lang="scss">
    @use "mixins" as *;

    // Tall enough to keep the end of the site out of sight, which the cube would push down.
    .trainer {
        max-width: 880px;
        margin: 0 auto;
        min-height: calc(100dvh - var(--topbar));
    }

    h1 {
        margin: 0 0 16px;
    }

    .lead {
        @include introduction;
    }

    .board {
        display: grid;
        grid-template-columns: minmax(220px, 380px) 1fr;
        align-items: start;
        gap: 32px;
        margin-top: 24px;
    }

    .sets {
        margin-top: 24px;

        @include segments;
    }

    .stats {
        display: flex;
        gap: 16px;
        margin: 0 0 8px;
        color: var(--muted);
        font-size: var(--size-small);
    }

    h2 {
        margin: 0 0 12px;

        @include section-heading;
    }

    .options {
        display: grid;
        // Four in a row, or fewer where the names need it.
        grid-template-columns: repeat(auto-fit, minmax(max(64px, 22%), 1fr));
        gap: 8px;

        button {
            position: relative;
            min-height: 52px;
            padding: 4px 8px;
            overflow-wrap: anywhere;
            border: 1px solid var(--line-strong);
            border-radius: var(--radius);
            background: var(--surface);
            color: var(--ink);
            font: 700 1rem var(--font-mono);
            cursor: pointer;

            @include pressable;
            @include hover-moves(translateY(-2px));

            &:disabled {
                cursor: default;
            }

            &.right {
                border-color: var(--ok);
                background: var(--ok);
                color: var(--bg);
            }

            // In the corner, so the name of the case stays where it was.
            :global(svg) {
                position: absolute;
                top: 4px;
                right: 4px;
            }

            &.wrong {
                border-color: var(--bad);
                background: var(--bad);
                color: var(--bg);
            }

            @include hover-capable {
                &:not(:disabled, :active):hover {
                    border-color: var(--ink);
                }
            }
        }
    }

    .feedback {
        min-height: 90px;
        margin-top: 16px;
    }

    .good {
        color: var(--ok);
        font-weight: 700;
    }

    .bad {
        color: var(--bad);
        font-weight: 700;
    }

    @include below(720px) {
        .board {
            grid-template-columns: 1fr;
        }
    }
</style>
