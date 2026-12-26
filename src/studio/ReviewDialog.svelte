<script lang="ts">
    import { untrack } from "svelte";
    import Icon from "../lib/Icon.svelte";
    import LessonText from "../lib/LessonText.svelte";
    import { localizePage } from "../lib/content/english.ts";
    import { i18n } from "../lib/i18n.svelte.ts";
    import { sectionColor } from "../lib/sections.ts";
    import ChangeList from "./ChangeList.svelte";
    import PreviewDialog from "./PreviewDialog.svelte";
    import { changesBetween } from "./changes.ts";
    import { store, type Lesson, type LessonLink } from "./lessons.ts";
    import { markedBlocks } from "./marks.ts";
    import { say } from "./messages.ts";
    import { stable } from "./shared/merge.ts";
    import { bundleOf } from "./shared/pages.ts";

    interface Props {
        canPublish: boolean;
        /** Colour of the section the lesson belongs to. */
        accent: string;
        /** Opens a saved copy of the lesson, or nothing after telling what went wrong. */
        onopen: (path: string, version: string) => Promise<Lesson | undefined>;
        onpublish: (path: string, version: string) => void;
    }

    let { canPublish, accent, onopen, onpublish }: Props = $props();

    /** What was changed, where a word that took the place of another counts with it. */
    const MARKED = ":is(del, ins:not(del + ins), .added, .removed)";

    let dialog = $state<PreviewDialog>();
    let link = $state.raw<LessonLink>();
    let lesson = $state.raw<Lesson>();
    /** The copy on the site, if there is one. */
    let live = $state.raw<Lesson>();
    let isMarking = $state(false);
    let body = $state<HTMLElement>();
    let isWhole = $state(false);
    /** Which change was brought into view last. */
    let at = $state(-1);
    let count = $state(0);
    /** Where the reader was in the page before its marks came or went. */
    let place: number | undefined;

    const marked = $derived(
        lesson && live && isMarking ? markedBlocks(i18n.locale, live.blocks, lesson.blocks) : undefined,
    );
    const changes = $derived(lesson && live ? changesBetween(i18n.locale, live, lesson) : []);
    const isRecoloured = $derived(Boolean(live) && live?.color !== lesson?.color);
    const hasSummary = $derived(changes.length > 0 || isRecoloured);
    const isSame = $derived(!changes.length && !isRecoloured && stable(live?.blocks) === stable(lesson?.blocks));

    /** The page as the site builds it from the same copy. */
    const page = $derived.by(() => {
        if (!lesson) {
            return undefined;
        }

        const { page: vi, english } = bundleOf(lesson.path, marked ? { ...lesson, blocks: marked } : lesson);

        return i18n.locale === "en" && english ? localizePage(vi, english) : vi;
    });

    const found = (): Element[] => [...(body?.querySelectorAll(`article ${MARKED}`) ?? [])];

    function toNext(): void {
        const all = found();

        at = (at + 1) % (all.length || 1);
        all[at]?.scrollIntoView({ block: "center" });
    }

    const articleTop = () => body?.querySelector("article")?.offsetTop ?? 0;

    function toggleMarks(): void {
        place = (body?.scrollTop ?? 0) - articleTop();
        isMarking = !isMarking;
    }

    $effect(() => {
        if (!page || !isWhole) {
            return;
        }

        count = marked ? found().length : 0;
        at = -1;

        // The first change may be far down, while a summary above the page is read before it.
        if (place !== undefined) {
            body?.scrollTo(0, articleTop() + place);
            place = undefined;
        } else if (marked && !hasSummary) {
            untrack(toNext);
        }
    });

    export async function show(next: LessonLink, from: Element | null): Promise<void> {
        const after = await onopen(next.path, next.draft);
        const before = next.published ? await onopen(next.path, next.published) : undefined;

        if (!after || (next.published && !before)) {
            return;
        }

        link = next;
        lesson = after;
        live = before;
        at = -1;
        isMarking = Boolean(before) && !isSame;
        dialog?.show(from);
    }
</script>

{#snippet tools()}
    {#if marked && count}
        <button
            type="button"
            class="icon-button next"
            aria-label={say("nextChange")}
            data-tip={say("nextChange")}
            onclick={toNext}
        >
            <Icon name="down" /><span aria-hidden="true">{at + 1}/{count}</span>
        </button>
    {/if}
    <button
        type="button"
        class={["icon-button", { active: isMarking }]}
        aria-pressed={isMarking}
        aria-label={say("changes")}
        data-tip={say("changes")}
        onclick={toggleMarks}
    >
        <Icon name="marks" />
    </button>
{/snippet}

<PreviewDialog
    bind:this={dialog}
    bind:body
    author={link?.author}
    {canPublish}
    onpublish={() => link && onpublish(link.path, link.draft)}
    onclosed={() => (lesson = undefined)}
    tools={live && !isSame ? tools : undefined}
>
    {#if page}
        {#if marked && hasSummary}
            <div class="summary">
                {#if isRecoloured}
                    <p class="colors" data-tip={say("sectionColor")}>
                        <span style:background={sectionColor(live?.color)}></span>
                        <Icon name="arrow-right" size={16} />
                        <span style:background={sectionColor(lesson?.color)}></span>
                    </p>
                {/if}
                <ChangeList {changes} />
            </div>
        {/if}
        {#key isMarking}
            <LessonText {accent} {page} pictureOf={(file) => ({ src: store.pictureUrl(file) })} bind:isWhole />
        {/key}
    {/if}
</PreviewDialog>

<style lang="scss">
    .next {
        display: inline-flex;
        gap: 4px;
        width: auto;
        padding-inline: 8px;
        font-size: var(--size-small);
        font-variant-numeric: tabular-nums;

        span {
            min-width: 5ch;
        }
    }

    .summary {
        display: grid;
        gap: 12px;
        max-width: 48rem;
        margin-bottom: 32px;
        padding-bottom: 20px;
        border-bottom: 1px solid var(--line);
    }

    .colors {
        display: flex;
        gap: 8px;
        align-items: center;
        margin: 0;
        color: var(--muted);

        span {
            width: 16px;
            height: 16px;
            border-radius: 50%;
        }
    }
</style>
