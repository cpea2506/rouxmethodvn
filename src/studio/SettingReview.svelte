<script lang="ts">
    import Contact from "../lib/Contact.svelte";
    import Footer from "../lib/Footer.svelte";
    import Home from "../lib/Home.svelte";
    import Icon from "../lib/Icon.svelte";
    import Trainer from "../lib/Trainer.svelte";
    import type { PracticeSet, SettingName, Settings } from "../lib/content/settings.ts";
    import { trainerCasesOf, type TrainerCase } from "../lib/content/trainer.ts";
    import ChangeList from "./ChangeList.svelte";
    import PreviewDialog from "./PreviewDialog.svelte";
    import { store, type PageLink, type Setting } from "./lessons.ts";
    import { say } from "./messages.ts";
    import { bundleOf } from "./shared/pages.ts";
    import { changesIn } from "./settings.ts";

    interface Props {
        canPublish: boolean;
        accentOf: (path: string) => string;
        titleOf: (path: string) => string;
        /** Opens a saved copy of a page, or nothing after telling what went wrong. */
        onopen: (path: string, version?: string) => Promise<Setting | undefined>;
        onpublish: (path: string, version: string) => void;
    }

    let { canPublish, accentOf, titleOf, onopen, onpublish }: Props = $props();

    let dialog = $state<PreviewDialog>();
    let link = $state.raw<PageLink>();
    let shown = $state.raw<Setting>();
    let live = $state.raw<Setting>();
    /** The details of the site, which the contact page shows some of. */
    let site = $state.raw<Settings["site"]>();
    let isMarking = $state(false);

    const contentOf = <Name extends SettingName>(name: Name) =>
        (shown?.path === name ? shown.content : {}) as unknown as Settings[Name];
    const changes = $derived(shown && live ? changesIn(shown.path, live.content, shown.content) : []);

    export async function show(next: PageLink, from: Element | null): Promise<void> {
        const [after, before, details] = [
            await onopen(next.path, next.draft),
            next.published ? await onopen(next.path, next.published) : undefined,
            next.path === "contact" ? await onopen("site") : undefined,
        ];

        if (!after || (next.published && !before) || (next.path === "contact" && !details)) {
            return;
        }

        link = next;
        shown = after;
        live = before;
        site = details?.content as unknown as Settings["site"];
        isMarking = Boolean(before);
        dialog?.show(from);
    }

    async function casesOf({ source, groups }: PracticeSet): Promise<TrainerCase[]> {
        return trainerCasesOf(bundleOf(source, await store.open(source)).page, groups);
    }
</script>

{#snippet tools()}
    <button
        type="button"
        class={["icon-button", { active: isMarking }]}
        aria-pressed={isMarking}
        aria-label={say("changes")}
        data-tip={say("changes")}
        onclick={() => (isMarking = !isMarking)}
    >
        <Icon name="marks" />
    </button>
{/snippet}

<PreviewDialog
    bind:this={dialog}
    author={link?.author}
    {canPublish}
    onpublish={() => link && onpublish(link.path, link.draft)}
    onclosed={() => (shown = undefined)}
    tools={changes.length ? tools : undefined}
>
    {#if shown}
        {#if isMarking && changes.length}<div class="summary"><ChangeList {changes} /></div>{/if}
        {#if shown.path === "home"}
            <Home content={contentOf("home")} {accentOf} />
        {:else if shown.path === "contact" && site}
            <Contact content={contentOf("contact")} {site} date={new Date().toISOString()} />
        {:else if shown.path === "practice"}
            <Trainer content={contentOf("practice")} {titleOf} load={casesOf} />
        {:else if shown.path === "site"}
            {const { name, description } = $derived(contentOf("site"))}
            <h1>{name}</h1>
            <p>{description}</p>
            <Footer site={contentOf("site")} />
        {/if}
    {/if}
</PreviewDialog>

<style lang="scss">
    .summary {
        max-width: 48rem;
        margin-bottom: 32px;
        padding-bottom: 20px;
        border-bottom: 1px solid var(--line);
    }
</style>
