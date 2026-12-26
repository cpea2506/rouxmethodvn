<script lang="ts">
    import Icon from "../lib/Icon.svelte";
    import { i18n } from "../lib/i18n.svelte.ts";
    import { href } from "../lib/router.svelte.ts";
    import type { Localized } from "../lib/types.ts";
    import { parentOf, type LessonLink, type PageLink, type SettingLink } from "./lessons.ts";
    import { say } from "./messages.ts";

    interface Props {
        /** Pages beside the lessons, which are always there. */
        pages: SettingLink[];
        lessons: LessonLink[];
        path: string;
        accentOf: (path: string) => string;
        canReorder: boolean;
        /** What went wrong, shown in the dialog because it covers the page. */
        problem: string;
        /** Clears what went wrong before, as the dialog opens. */
        onask: () => void;
        onreorder: (paths: string[]) => void;
        oncreate: (title: Localized<string>, parent: string) => Promise<boolean>;
        /** Shows who may publish, for those who decide on it. */
        onpeople?: () => void;
    }

    let { pages, lessons, path, accentOf, canReorder, problem, onask, onreorder, oncreate, onpeople }: Props = $props();

    let dialog = $state<HTMLDialogElement>();
    let title = $state<Localized<string>>({ vi: "", en: "" });
    let parent = $state("");

    const isUnder = (each: string, root: string): boolean => each === root || each.startsWith(`${root}/`);

    const childrenOf = (root: string) => lessons.filter((each) => parentOf(each.path) === root);

    /** Lists each lesson right after its parent, as the menu of the site does. */
    const rows = $derived.by(() => {
        const visit = (root: string): LessonLink[] => childrenOf(root).flatMap((each) => [each, ...visit(each.path)]);

        return visit("");
    });

    const siblings = $derived(rows.filter((each) => parentOf(each.path) === parentOf(path)));
    const index = $derived(siblings.findIndex((each) => each.path === path));

    function shift(direction: -1 | 1): void {
        const neighbour = siblings[index + direction]?.path;

        if (!neighbour) {
            return;
        }

        const paths = rows.map((each) => each.path);
        const [first, second] = direction < 0 ? [neighbour, path] : [path, neighbour];
        const family = (root: string) => paths.filter((each) => isUnder(each, root));
        const at = paths.indexOf(first);

        onreorder([
            ...paths.slice(0, at),
            ...family(second),
            ...family(first),
            ...paths.slice(at + family(first).length + family(second).length),
        ]);
    }

    async function create(event: SubmitEvent): Promise<void> {
        event.preventDefault();
        const isMade = await oncreate($state.snapshot(title), parent);

        if (!isMade) {
            return;
        }

        dialog?.close();
    }

    function ask(): void {
        // A new lesson most often belongs beside the one that is open.
        parent = parentOf(path);
        title = { vi: "", en: "" };
        onask();
        dialog?.showModal();
    }
</script>

{#snippet draftMark({ draft, published }: Pick<PageLink, "draft" | "published">)}
    {#if draft !== published}<small>{say("draftShort")}</small>{/if}
{/snippet}

{#snippet branch({ path: each, title: name, ...copies }: LessonLink)}
    {const children = $derived(childrenOf(each))}
    <li style:--accent={accentOf(each)}>
        <div class="row">
            <a
                class={{ current: each === path, top: !each.includes("/") }}
                href={href(each)}
                aria-current={each === path ? "page" : undefined}
            >
                <span>
                    {name[i18n.locale]}
                    {@render draftMark(copies)}
                </span>
            </a>
            {#if canReorder && each === path}
                <div class="order">
                    <button
                        type="button"
                        class="icon-button"
                        disabled={index <= 0}
                        aria-label={say("moveUp")}
                        data-tip={say("moveUp")}
                        onclick={() => shift(-1)}
                    >
                        <Icon name="up" size={16} />
                    </button>
                    <button
                        type="button"
                        class="icon-button"
                        disabled={index >= siblings.length - 1}
                        aria-label={say("moveDown")}
                        data-tip={say("moveDown")}
                        onclick={() => shift(1)}
                    >
                        <Icon name="down" size={16} />
                    </button>
                </div>
            {/if}
        </div>
        {#if children.length}
            <ul>
                {#each children as child (child.path)}{@render branch(child)}{/each}
            </ul>
        {/if}
    </li>
{/snippet}

<div class="head">
    <h2>{say("lessons")}</h2>
    <button type="button" class="icon-button" aria-label={say("newLesson")} data-tip={say("newLesson")} onclick={ask}>
        <Icon name="plus" />
    </button>
    {#if onpeople}
        <button
            type="button"
            class="icon-button"
            aria-label={say("whoPublishes")}
            data-tip={say("whoPublishes")}
            onclick={onpeople}
        >
            <Icon name="people" />
        </button>
    {/if}
</div>
<nav aria-label={say("lessons")}>
    <ul class="pages">
        {#each pages as each (each.path)}
            <li>
                <a
                    class={["page", { current: each.path === path }]}
                    href={href(each.path)}
                    aria-current={each.path === path ? "page" : undefined}
                >
                    <span>{say(`page-${each.path}`)} {@render draftMark(each)}</span>
                </a>
            </li>
        {/each}
    </ul>
    <ul>
        {#each childrenOf("") as lesson (lesson.path)}{@render branch(lesson)}{/each}
    </ul>
</nav>

<dialog bind:this={dialog} aria-labelledby="new-lesson">
    <form onsubmit={create}>
        <h2 id="new-lesson">{say("newLesson")}</h2>
        <label>
            <span>{say("nameVi")} <span class="star" aria-hidden="true">*</span></span>
            <input required maxlength="80" bind:value={title.vi} />
        </label>
        <label>
            <span>{say("nameEn")}</span>
            <input maxlength="80" bind:value={title.en} />
        </label>
        <label>
            <span>{say("under")}</span>
            <select bind:value={parent}>
                <option value="">{say("topLevel")}</option>
                {#each rows.filter((each) => each.path.split("/").length < 3) as each (each.path)}
                    <option value={each.path}>
                        {"\u00a0\u00a0".repeat(each.path.split("/").length - 1)}{each.title[i18n.locale]}
                    </option>
                {/each}
            </select>
        </label>
        {#if problem}<p class="note bad" role="alert">{problem}</p>{/if}
        <div class="buttons">
            <button type="button" class="button ghost" onclick={() => dialog?.close()}>
                {say("cancel")}
            </button>
            <button class="button">{say("create")}</button>
        </div>
    </form>
</dialog>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    ul {
        margin: 0;
        padding: 0;
        list-style: none;

        ul {
            @include lesson-rail;
        }
    }

    nav > ul > li {
        margin-bottom: 4px;
    }

    .page {
        padding-left: 22px;
    }

    .pages {
        margin-bottom: 12px;
        padding-bottom: 8px;
        border-bottom: 1px solid var(--line);
    }

    // Only the lessons scroll, so the buttons above them stay in view.
    nav {
        flex: 1;
        min-height: 0;
        margin: 0 -16px;
        padding: 16px 16px 48px;
        overflow: auto;
        overscroll-behavior: contain;
        touch-action: pan-y;
        mask-image: linear-gradient(transparent, #000 16px);
    }

    .head {
        display: flex;
        gap: 2px;
        align-items: center;
        min-height: 52px;
        margin: 0 -16px;
        padding: 0 10px 0 24px;

        h2 {
            flex: 1;
            margin: 0;
            font-size: var(--size-control);
            font-weight: 600;
        }

        .icon-button {
            width: 36px;
            height: 36px;

            @include touch {
                width: 44px;
                height: 44px;
            }
        }
    }

    .row {
        position: relative;
    }

    a {
        @include lesson-link;
        overflow-wrap: anywhere;
    }

    // The buttons lie on the row of the open lesson, whose name keeps clear of them.
    .row:has(.order) a {
        padding-right: 66px;

        @include touch {
            padding-right: 94px;
        }
    }

    .order {
        position: absolute;
        inset: 0 3px 0 auto;
        display: flex;
        align-items: center;
    }

    small {
        margin-left: 4px;
        color: var(--muted);
        font-size: var(--size-tiny);
        font-weight: 400;
    }

    .order .icon-button {
        flex: none;
        width: 28px;
        height: 28px;
        border-radius: var(--radius-small);

        @include hover-capable {
            &:hover {
                background: var(--line-strong);
            }
        }

        @include touch {
            width: 44px;
            height: 44px;
        }
    }

    dialog {
        @include dialog(420px);
    }

    form {
        display: grid;
        gap: 16px;
    }

    label {
        @include labelled;
    }

    input {
        @include field;
    }

    select {
        @include dropdown;
    }
</style>
