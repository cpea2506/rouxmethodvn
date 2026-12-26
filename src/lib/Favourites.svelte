<script lang="ts">
    import LessonText from "./LessonText.svelte";
    import LoadFailed from "./LoadFailed.svelte";
    import type { PageBundle } from "./content/english.ts";
    import { figuresIn } from "./content/figures.ts";
    import type { DisplayBlock, Page } from "./content/types.ts";
    import { t } from "./i18n.svelte.ts";
    import { favourites } from "./reader-marks.svelte.ts";
    import { href } from "./router.svelte.ts";
    import { learnableIdsOf, loadBundle, pageOf, pagePaths } from "./site.ts";

    // A card stays until the page is left, so a star taken off by mistake can be put back.
    const ids = new Set(pagePaths.flatMap(learnableIdsOf).filter(favourites.has));
    const paths = pagePaths.filter((path) => learnableIdsOf(path).some((id) => ids.has(id)));

    let bundles = $state.raw<PageBundle[]>();
    let hasFailed = $state(false);

    void Promise.all(paths.map(loadBundle)).then(
        (loaded) => (bundles = loaded.filter((each) => each !== undefined)),
        () => (hasFailed = true),
    );

    const blocksOf = ({ path, title, blocks }: Page): DisplayBlock[] => [
        { type: "heading", level: 2, id: path, runs: [{ text: title, href: `/${path}` }] },
        ...figuresIn(blocks)
            .filter(({ id }) => ids.has(id))
            .map((figure) => ({ ...figure, type: "figure" as const, newGrid: undefined, mark: undefined })),
    ];

    const page = $derived<Page>({
        path: "favourites",
        title: t("navFavourites"),
        banner: "",
        blocks: (bundles ?? []).map(pageOf).flatMap(blocksOf),
    });

    const addressOf = (id: string): string => href(paths.find((path) => learnableIdsOf(path).includes(id)) ?? "", id);
</script>

{#if hasFailed}
    <LoadFailed />
{:else if bundles}
    <LessonText {page} accent="var(--ink)" pictureOf={() => undefined} {addressOf} hasMore>
        {#snippet intro()}
            {#if !ids.size}<p class="empty">{t("favouritesEmpty")}</p>{/if}
        {/snippet}
    </LessonText>
{/if}
