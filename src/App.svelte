<script lang="ts">
    import { onMount, tick, untrack } from "svelte";
    import Contact from "./lib/Contact.svelte";
    import Home from "./lib/Home.svelte";
    import LoadFailed from "./lib/LoadFailed.svelte";
    import Favourites from "./lib/Favourites.svelte";
    import Footer from "./lib/Footer.svelte";
    import { i18n, said, t } from "./lib/i18n.svelte.ts";
    import PageView from "./lib/PageView.svelte";
    import SearchPalette from "./lib/SearchPalette.svelte";
    import Sidebar from "./lib/Sidebar.svelte";
    import Toc from "./lib/Toc.svelte";
    import Tooltip from "./lib/Tooltip.svelte";
    import TopBar from "./lib/TopBar.svelte";
    import Trainer from "./lib/Trainer.svelte";
    import { href, route, startRouter } from "./lib/router.svelte.ts";
    import { scrollBack, scrollToAnchor } from "./lib/scroll.ts";
    import type { PageBundle } from "./lib/content/english.ts";
    import {
        accentOf,
        cubeCount,
        hasPage,
        loadBundle,
        loadTrainerCases,
        pageOf,
        pagePaths,
        settings,
        titleOf,
        trainerCaseCount,
    } from "./lib/site.ts";
    import meta from "./content/meta.json";

    interface Props {
        /** The page the reader lands on, loaded before the site starts so nothing is blank. */
        initial?: PageBundle;
    }

    let { initial }: Props = $props();

    let isSearchOpen = $state(false);
    let isMenuOpen = $state(false);

    let bundle = $state.raw(untrack(() => initial));
    let failedPath = $state("");
    let main = $state<HTMLElement>();
    let topBar = $state<TopBar>();

    // Reads only the path, because a page the route has left must not show under the new address.
    $effect(() => {
        const { path } = route;

        failedPath = "";

        void loadBundle(path).then(
            (loaded) => {
                if (path === route.path) {
                    bundle = loaded;
                }
            },
            () => {
                if (path === route.path) {
                    failedPath = path;
                }
            },
        );
    });

    const page = $derived(bundle?.page.path === route.path ? pageOf(bundle) : undefined);
    const isLoading = $derived(hasPage(route.path) && !page);
    const shownPath = $derived(isLoading ? undefined : route.path);
    const isContact = $derived(route.path === "contact");
    const isHome = $derived(!route.path);
    const isPractice = $derived(route.path === "practice");
    /** Pages of their own shape, which stand in the middle without the lists of a lesson. */
    const isSingle = $derived(isHome || isContact || isPractice);

    const stats = $derived([
        { target: pagePaths.length, label: t("homeStatPages") },
        { target: cubeCount, label: t("homeStatCubes") },
        { target: trainerCaseCount, label: said(settings.practice.count) },
    ]);

    function isTyping(target: EventTarget | null): boolean {
        return target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
    }

    function onKeydown(event: KeyboardEvent): void {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
            event.preventDefault();
            isSearchOpen = true;
        } else if (event.key === "/" && !isTyping(event.target) && !isSearchOpen) {
            event.preventDefault();
            isSearchOpen = true;
        } else if (event.key === "Escape" && isMenuOpen && !isSearchOpen) {
            closeMenu();
        }
    }

    /** Closes the menu and stays on the page, unlike following a link in it. */
    function closeMenu(): void {
        isMenuOpen = false;
        topBar?.focusMenu();
    }

    /** Skips to the content without the link itself, whose address would be read as a page. */
    function skip(event: MouseEvent): void {
        event.preventDefault();
        main?.focus();
    }

    const headingOf = (path: string): string => {
        if (path === "contact") {
            return said(settings.contact.title);
        }

        if (path === "favourites") {
            return t("navFavourites");
        }

        if (path === "practice") {
            return said(settings.practice.title);
        }

        return path && !hasPage(path) ? t("notFoundTitle") : "";
    };

    $effect(() => {
        const title = page?.title ?? headingOf(route.path);

        document.title = title ? `${title} · ${settings.site.name}` : settings.site.name;
    });

    let isWhole = $state(false);
    let isFirst = true;

    // Reads the anchor and the path of the shown page, never the page itself, or switching language
    // would scroll the reader back to the top.
    $effect(() => {
        const { anchor } = route;
        const isShown = shownPath !== undefined;

        isMenuOpen = false;

        if (!isShown) {
            return;
        }

        void tick().then(() => {
            if (scrollBack()) {
                return;
            }

            // The page a reader lands on was readable before, so it stays where they scrolled to.
            const isLanding = isFirst;

            isFirst = false;

            if (scrollToAnchor(anchor) || isLanding) {
                return;
            }

            scrollTo(0, 0);
            // Screen readers announce the new page by its title.
            document.getElementById("page-title")?.focus({ preventScroll: true });
        });
    });

    $effect(() => {
        document.documentElement.lang = i18n.locale;
    });

    onMount(startRouter);

    // Avoids `svelte:window` because Bun's dev server leaves its window target undefined.
    $effect(() => {
        window.addEventListener("keydown", onKeydown);

        return () => window.removeEventListener("keydown", onKeydown);
    });
</script>

<Tooltip />
<a class="skip" href="#main" onclick={skip}>{t("skipToContent")}</a>
<TopBar
    bind:this={topBar}
    onSearch={() => (isSearchOpen = true)}
    onMenu={() => (isMenuOpen = !isMenuOpen)}
    {isMenuOpen}
    name={settings.site.name}
/>

<div class={["shell", { single: isSingle }]}>
    <Sidebar isOpen={isMenuOpen} isBeside={!isSingle} onNavigate={() => (isMenuOpen = false)} onClose={closeMenu} />

    <button class={["scrim", { open: isMenuOpen }]} type="button" aria-label={t("closeMenu")} onclick={closeMenu}
    ></button>

    <!-- The footer ends the text and not the lists beside it, which it would push under the top bar. -->
    <div class="column">
        <main id="main" bind:this={main} tabindex="-1">
            {#if isPractice}
                <Trainer content={settings.practice} {titleOf} load={loadTrainerCases} />
            {:else if route.path === "favourites"}
                <Favourites />
            {:else if isContact}
                <Contact content={settings.contact} site={settings.site} date={meta.updated} />
            {:else if page}
                {#key page.path}<PageView {page} bind:isWhole />{/key}
            {:else if isHome}
                <Home content={settings.home} {stats} {accentOf} />
            {:else if failedPath}
                <LoadFailed />
            {:else if !isLoading}
                <h1 id="page-title" tabindex="-1">{t("notFoundTitle")}</h1>
                <p>{t("notFoundText")}</p>
                <p><a class="home" href={href("")}>{t("notFoundHome")}</a></p>
            {/if}
        </main>

        <Footer site={settings.site} />
    </div>

    {#if page}
        <div class="toc"><Toc {page} {isWhole} /></div>
    {/if}
</div>

<SearchPalette isOpen={isSearchOpen} onClose={() => (isSearchOpen = false)} />

<style lang="scss">
    @use "mixins" as *;

    .skip {
        position: absolute;
        top: 8px;
        left: 12px;
        z-index: 50;
        padding: 10px 14px;
        border-radius: var(--radius-small);
        background: var(--ink);
        color: var(--bg);

        &:not(:focus) {
            transform: translateY(calc(-100% - 12px));
        }
    }
    .shell {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 208px;
        gap: 56px;
        width: 100%;
        max-width: 1600px;
        margin: 0 auto;
        padding: 0 32px;

        &.single {
            display: block;
            padding: 0 24px;
        }
    }
    @include above($wide) {
        .shell:not(.single) {
            grid-template-columns: 230px minmax(0, 1fr) 208px;
            gap: 48px;
            max-width: 1720px;
        }
    }
    .column {
        min-width: 0;
    }
    main {
        padding: 48px 0 96px;

        > h1 {
            margin-bottom: 20px;
        }
    }
    .toc {
        padding-top: 48px;
    }
    .home {
        @include text-link;
    }
    @include below($parts) {
        .shell {
            grid-template-columns: minmax(0, 1fr);
        }
        .toc {
            display: none;
        }
    }
    .scrim {
        display: none;
    }
    @include compact {
        .scrim {
            z-index: 19;

            @include scrim;
        }

        .shell {
            display: block;
            padding: 0 16px;
        }
    }
</style>
