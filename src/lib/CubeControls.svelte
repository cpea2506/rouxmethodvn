<script lang="ts">
    import Icon from "./Icon.svelte";
    import { t } from "./i18n.svelte.ts";

    interface Props {
        /** Moves to list under the buttons, empty when the text beside the cube shows them. */
        moves: readonly { label: string }[];
        /** Number of moves the cube plays. */
        length: number;
        /** Moves done so far, with the share of the one under way. */
        progress: number;
        /** Index of the move being played, or -1. */
        activeMove: number;
        isPlaying: boolean;
        stages: readonly { label: string; moves: number }[];
        ontoggle: () => void;
        onstep: (direction: 1 | -1) => void;
        onrestart: () => void;
        onseek: (movesDone: number) => void;
    }

    let { moves, length, progress, activeMove, isPlaying, stages, ontoggle, onstep, onrestart, onseek }: Props =
        $props();

    const stageStarts = $derived(stages.map((_, i) => stages.slice(0, i).reduce((sum, stage) => sum + stage.moves, 0)));
    const activeStage = $derived(
        stageStarts.findLastIndex((start) => start <= Math.min(Math.floor(progress + 1e-6), length - 1)),
    );
</script>

<div class="controls" role="group" aria-label={t("controls")}>
    {#if length}
        <button type="button" onclick={() => onstep(-1)} aria-label={t("stepBack")} data-tip={t("stepBack")}>
            <Icon name="previous" size={18} />
        </button>
        <button
            type="button"
            class="primary"
            onclick={ontoggle}
            aria-label={isPlaying ? t("pause") : t("play")}
            data-tip={isPlaying ? t("pause") : t("play")}
        >
            <Icon name={isPlaying ? "pause" : "play"} size={22} />
        </button>
        <button type="button" onclick={() => onstep(1)} aria-label={t("stepForward")} data-tip={t("stepForward")}>
            <Icon name="next" size={18} />
        </button>
    {/if}
    <button type="button" onclick={onrestart} aria-label={t("resetCube")} data-tip={t("resetCube")}>
        <Icon name="reset" size={18} />
    </button>
</div>

{#if stages.length}
    <ol class="stages" aria-label={t("stages")}>
        {#each stages as stage, i}
            <li>
                <button
                    type="button"
                    class={{ active: i === activeStage, done: i < activeStage }}
                    aria-current={i === activeStage}
                    onclick={() => onseek(stageStarts[i] ?? 0)}
                >
                    <span class="mono">{i + 1}</span>
                    {stage.label}
                </button>
            </li>
        {/each}
    </ol>
{/if}

{#if moves.length}
    <ol class="sequence" aria-label={t("moves")}>
        {#each moves as move, i}
            <li>
                <button
                    type="button"
                    class={{ active: i === activeMove }}
                    aria-current={i === activeMove}
                    onclick={() => onseek(i + 1)}
                >
                    {move.label}
                </button>
            </li>
        {/each}
    </ol>
{/if}

<style lang="scss">
    @use "mixins" as *;

    .controls {
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 4px;
        border: 1px solid var(--line);
        border-radius: 999px;
        background: var(--surface);

        button {
            display: grid;
            place-items: center;
            width: 36px;
            height: 36px;
            border: 0;
            border-radius: 50%;
            background: none;
            color: var(--ink);
            cursor: pointer;

            @include pressable;

            &.primary {
                width: 42px;
                height: 42px;
                background: var(--ink);
                color: var(--bg);

                @include touch {
                    width: 46px;
                    height: 46px;
                }
            }

            @include hover-capable {
                &:not(.primary):hover {
                    background: var(--wash);
                }
            }

            @include touch {
                width: 46px;
                height: 46px;
            }
        }
    }

    // Holds against the lists of a lesson, which the cube can stand among.
    .stages li,
    .sequence li {
        margin: 0;
        padding: 0;
    }

    .stages {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 6px;
        margin: 0;
        padding: 0;
        list-style: none;

        button {
            display: inline-flex;
            gap: 6px;
            align-items: baseline;
            padding: 4px 10px;
            border: 1px solid var(--line);
            border-radius: var(--radius-small);
            background: none;
            color: var(--muted);
            font: inherit;
            font-size: var(--size-small);
            cursor: pointer;

            @include pressable;

            @include touch {
                align-items: center;
                min-height: 44px;
            }

            &.done {
                color: var(--ink);
            }

            &.active {
                border-color: var(--ink);
                background: var(--ink);
                color: var(--bg);
            }

            @include hover-capable {
                &:not(.active):hover {
                    background: var(--wash);
                    color: var(--ink);
                }
            }
        }
    }

    .sequence {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 3px;
        margin: 0;
        padding: 0;
        list-style: none;
        font-family: var(--font-mono);
        font-size: var(--size-small);

        button {
            min-width: 28px;
            padding: 2px 6px;
            border: 0;
            border-radius: var(--radius-small);
            background: none;
            color: var(--muted);
            font: inherit;
            cursor: pointer;

            @include pressable;

            @include touch {
                min-width: 44px;
                min-height: 44px;
            }

            &.active {
                background: var(--ink);
                color: var(--bg);
            }

            @include hover-capable {
                &:not(.active):hover {
                    color: var(--ink);
                }
            }
        }
    }
</style>
