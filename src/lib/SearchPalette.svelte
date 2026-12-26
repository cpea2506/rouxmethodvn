<script lang="ts">
    import { tick } from "svelte";
    import Icon from "./Icon.svelte";
    import LoadFailed from "./LoadFailed.svelte";
    import { t } from "./i18n.svelte.ts";
    import { navigate } from "./router.svelte.ts";
    import { loadSearchIndex } from "./site.ts";
    import { normalizeText } from "./text.ts";
    import type { SearchEntry } from "./content/types.ts";

    interface Props {
        isOpen: boolean;
        onClose: () => void;
    }

    const MAX_RESULTS = 40;
    const SUGGESTION_COUNT = 8;
    const KIND_WEIGHT: Record<SearchEntry["kind"], number> = { page: 3, section: 2, alg: 1 };

    let { isOpen, onClose }: Props = $props();

    let dialog = $state<HTMLDialogElement>();
    let input = $state<HTMLInputElement>();
    let query = $state("");
    let active = $state(0);
    let entries = $state.raw<SearchEntry[]>([]);
    let hasFailed = $state(false);

    const kindLabel = (kind: SearchEntry["kind"]) =>
        kind === "page" ? t("kindPage") : kind === "section" ? t("kindSection") : t("kindAlg");

    const MOVES = /^([URFDLBMESxyzurfdlb]w?[2']?\s*)+$/;
    const asWritten = (text: string) => text.replace(/[’‘]/g, "'").replace(/\s+/g, "");

    /** Finds a sequence such as "R U R'" inside the algorithms, where capitals matter. */
    function withMoves(text: string): SearchEntry[] {
        if (text.length < 3 || !MOVES.test(text.replace(/[’‘]/g, "'"))) {
            return [];
        }

        const written = asWritten(text);

        return entries.filter((entry) => entry.kind === "alg" && asWritten(entry.context).includes(written));
    }

    const results = $derived.by(() => {
        const text = query.trim();
        const moves = withMoves(text);
        // Single letters match every word, so spaced moves are not looked up as words. Names such as
        // LSE and F2L also read as moves, and there the words come first.
        const found = moves.length && /\s/.test(text) ? moves : [...withWords(text), ...moves];

        return [...new Set(found)].slice(0, MAX_RESULTS);
    });

    function withWords(text: string): SearchEntry[] {
        const terms = normalizeText(text.replace(/[’‘]/g, "'")).split(/\s+/).filter(Boolean);

        if (!terms.length) {
            return entries.filter((entry) => entry.kind === "page").slice(0, SUGGESTION_COUNT);
        }

        return entries
            .map((entry) => {
                if (!terms.every((term) => entry.haystack.includes(term))) {
                    return null;
                }

                const title = normalizeText(entry.title);

                const score =
                    terms.reduce((sum, term) => sum + (title.includes(term) ? 4 : 0), 0) + KIND_WEIGHT[entry.kind];

                return { entry, score };
            })
            .filter((hit): hit is { entry: SearchEntry; score: number } => hit !== null)
            .sort((a, b) => b.score - a.score)
            .map((hit) => hit.entry);
    }

    // The search list downloads the first time the palette opens, and again after a language change.
    $effect(() => {
        if (!isOpen) {
            return;
        }

        hasFailed = false;
        let isOutdated = false;

        void loadSearchIndex().then(
            (loaded) => {
                if (!isOutdated) {
                    entries = loaded;
                }
            },
            () => (hasFailed = !isOutdated),
        );

        return () => (isOutdated = true);
    });

    $effect(() => {
        if (!dialog) {
            return;
        }

        if (isOpen && !dialog.open) {
            query = "";
            active = 0;
            dialog.showModal();
            void tick().then(() => input?.focus());
        } else if (!isOpen && dialog.open) {
            dialog.close();
        }
    });

    $effect(() => {
        void query;
        active = 0;
    });

    function choose(entry: SearchEntry | undefined): void {
        if (!entry) {
            return;
        }

        onClose();
        navigate(entry.path, entry.anchor);
    }

    function onKeydown(event: KeyboardEvent): void {
        // Enter also confirms a word in some Vietnamese keyboards, which must not open a result.
        if (event.isComposing) {
            return;
        }

        if (event.key === "ArrowDown") {
            event.preventDefault();
            active = Math.max(0, Math.min(active + 1, results.length - 1));
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            active = Math.max(active - 1, 0);
        } else if (event.key === "Enter") {
            event.preventDefault();
            choose(results[active]);
        }

        void tick().then(() => document.getElementById(`result-${active}`)?.scrollIntoView({ block: "nearest" }));
    }

    function clear(): void {
        query = "";
        input?.focus();
    }
</script>

<dialog bind:this={dialog} onclose={onClose} onclick={(e) => e.target === dialog && onClose()}>
    <div class="box">
        <div class="field">
            <Icon name="search" />
            <input
                bind:this={input}
                bind:value={query}
                type="search"
                role="combobox"
                aria-expanded={results.length > 0}
                aria-controls="results"
                aria-activedescendant={results.length ? `result-${active}` : undefined}
                aria-label={t("searchInputLabel")}
                placeholder={t("searchPlaceholder")}
                autocomplete="off"
                spellcheck="false"
                onkeydown={onKeydown}
            />
            {#if query}
                <button type="button" class="icon-button" aria-label={t("searchClear")} onclick={clear}>
                    <Icon name="close" size={18} />
                </button>
            {/if}
        </div>

        {#if hasFailed}
            <div class="empty"><LoadFailed /></div>
        {:else if query && entries.length && !results.length}
            <p class="empty">{t("searchEmpty", { query })}</p>
        {:else}
            {#if !query}<p class="heading">{t("searchSuggested")}</p>{/if}
            <ul id="results" role="listbox" aria-label={t("searchButton")}>
                {#each results as entry, i (entry.id)}
                    <li id={`result-${i}`} role="option" aria-selected={i === active} class={{ active: i === active }}>
                        <button
                            type="button"
                            tabindex="-1"
                            onmousemove={() => (active = i)}
                            onclick={() => choose(entry)}
                        >
                            <span class="kind">{kindLabel(entry.kind)}</span>
                            <span class="text">
                                <strong>{entry.title}</strong>
                                {#if entry.kind !== "page"}
                                    <small class={{ mono: entry.kind === "alg" }}>{entry.context}</small>
                                {/if}
                            </span>
                        </button>
                    </li>
                {/each}
            </ul>
        {/if}

        <p class="keys">
            <span>↑↓ {t("searchSelect")}</span><span>↵ {t("searchOpen")}</span>
            <span>Esc {t("searchClose")}</span>
        </p>
    </div>
</dialog>

<style lang="scss">
    @use "mixins" as *;

    dialog {
        // Interpolation keeps Sass from rewriting calc and rgb into other syntax.
        width: min(640px, #{"calc(100vw - 24px)"});
        margin: 12vh auto auto;
        padding: 0;

        @include floating-dialog;
    }

    .field {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 0 16px;
        border-bottom: 1px solid var(--line);
    }

    input {
        flex: 1;
        height: 56px;
        border: 0;
        background: none;
        color: inherit;
        font: inherit;
        font-size: var(--size-lead);

        &:focus-visible {
            outline: none;
        }

        // The page has its own button, the same in every browser.
        &::-webkit-search-cancel-button {
            display: none;
        }
    }

    ul {
        max-height: 50vh;
        margin: 0;
        padding: 6px;
        overflow-y: auto;
        overscroll-behavior: contain;
        list-style: none;
    }

    li {
        button {
            display: flex;
            gap: 12px;
            width: 100%;
            padding: 10px;
            border: 0;
            border-radius: var(--radius-small);
            background: none;
            color: inherit;
            text-align: left;
            cursor: pointer;
            transition: background-color 0.12s;

            &:active {
                background: var(--line);
            }
        }

        &.active button {
            background: var(--wash);
        }
    }

    .kind {
        flex: none;
        width: 72px;
        padding-top: 2px;
        color: var(--muted);
        font-size: var(--size-small);
    }

    .text {
        display: grid;
        min-width: 0;
    }

    small {
        overflow: hidden;
        color: var(--muted);
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .heading,
    .empty {
        margin: 0;
        padding: 12px 16px 0;
        color: var(--muted);
        font-size: var(--size-small);
    }

    .empty {
        padding-bottom: 16px;
        font: inherit;
    }

    .keys {
        display: flex;
        gap: 16px;
        margin: 0;
        padding: 10px 16px;
        border-top: 1px solid var(--line);
        color: var(--muted);
        font-size: var(--size-small);

        @include touch {
            display: none;
        }
    }
</style>
