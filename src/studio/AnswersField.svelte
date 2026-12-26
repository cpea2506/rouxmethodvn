<script lang="ts">
    import { answersIn, type Answers } from "../lib/content/trainer.ts";
    import { store } from "./lessons.ts";
    import { say } from "./messages.ts";
    import { bundleOf } from "./shared/pages.ts";

    interface Props {
        /** Lesson whose headings or cubes name the answers. */
        source: string;
        answers: string[];
        onchange: (answers: string[]) => void;
    }

    let { source, answers, onchange }: Props = $props();

    const NOTHING: Answers = { headings: [], names: [] };

    /** What the lesson offers, once it is known. */
    let offered = $state.raw<Answers>();

    // Any change to the form passes the same path again, which must not load the lesson anew.
    const path = $derived(source);

    const known = $derived(offered ? [...offered.headings, ...offered.names] : answers);

    const parts = $derived([
        { label: "answersHeadings", names: offered?.headings ?? [] },
        { label: "answersNames", names: offered?.names ?? [] },
        // An answer the lesson does not have can still be taken off.
        { label: "answersMissing", names: answers.filter((each) => !known.includes(each)) },
    ] as const);

    $effect(() => {
        const opened = path;
        let isCurrent = true;

        offered = undefined;

        if (opened) {
            store.open(opened).then(
                (lesson) => {
                    if (isCurrent) {
                        offered = answersIn(bundleOf(opened, lesson).page);
                    }
                },
                () => (offered = isCurrent ? NOTHING : offered),
            );
        }

        return () => (isCurrent = false);
    });

    /** Keeps the answers in the order of the lesson, whichever was ticked first. */
    const toggle = (name: string, isOn: boolean) =>
        onchange(
            [...new Set([...known, ...answers])].filter((each) => (each === name ? isOn : answers.includes(each))),
        );
</script>

{#each parts as { label, names } (label)}
    {#if names.length}
        <div class="answers" role="group" aria-label={say(label)}>
            <span>{say(label)}</span>
            {#each names as name (name)}
                <label>
                    <input
                        type="checkbox"
                        checked={answers.includes(name)}
                        onchange={({ currentTarget }) => toggle(name, currentTarget.checked)}
                    />
                    {name}
                </label>
            {/each}
        </div>
    {/if}
{/each}

<style lang="scss">
    @use "studio" as *;

    .answers {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 24px;
        // Room for one row, so the fields below stay where they are while the lesson loads.
        min-height: 44px;
        align-items: center;
    }

    span {
        flex-basis: 100%;
        color: var(--muted);
        font-size: var(--size-small);
    }

    label {
        @include check;
    }
</style>
