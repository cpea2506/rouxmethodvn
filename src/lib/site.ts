import indexData from "../content/app/index.json";
import { PAGES } from "../content/app/pages.ts";
import { localizePage, type PageBundle } from "./content/english.ts";
import { trainerCasesOf, type TrainerCase } from "./content/trainer.ts";
import type { PracticeSet } from "./content/settings.ts";
import type { NavNode, Page, Run, SearchEntry, SiteIndex } from "./content/types.ts";
import { present } from "./content/present.ts";
import { i18n } from "./i18n.svelte.ts";
import type { OutlineItem } from "./Outline.svelte";
import { sectionColor, sectionOf } from "./sections.ts";
import { isListed } from "./text.ts";

const index = indexData as unknown as SiteIndex;
const isEnglish = (): boolean => i18n.locale === "en";

const titled = (nodes: NavNode[]): NavNode[] =>
    nodes.map((node) => ({
        ...node,
        title: index.englishTitles[node.path] ?? node.title,
        children: titled(node.children),
    }));

const ENGLISH_NAV = titled(index.nav);

export const { settings } = index;
export const nav = (): NavNode[] => (isEnglish() ? ENGLISH_NAV : index.nav);
export const pagePaths: readonly string[] = index.order;
export const hasPage = (path: string): boolean => Object.hasOwn(PAGES, path);
/** Returns the name of a lesson in the language of the reader. */
export const titleOf = (path: string): string =>
    (isEnglish() ? index.englishTitles[path] : undefined) ?? index.titles[path] ?? path;

export const cubeCount = index.stats.cubes;
export const trainerCaseCount = index.stats.cases;
export const learnableIdsOf = (path: string): readonly string[] => index.learnable[path] ?? [];

// The search lists are the largest data, so each loads when it is first searched. The language is
// read before the await, so an effect calling this reruns when the language changes.
export async function loadSearchIndex(): Promise<SearchEntry[]> {
    const list = isEnglish()
        ? await import("../content/app/search-en.json")
        : await import("../content/app/search-vi.json");

    return list.default as unknown as SearchEntry[];
}

const bundles = new Map<string, Promise<PageBundle>>();

/** Loads a page with its translation once and reuses it, or returns nothing for an unknown path. */
export function loadBundle(path: string): Promise<PageBundle | undefined> {
    if (!hasPage(path)) {
        return Promise.resolve(undefined);
    }

    let bundle = bundles.get(path);

    if (!bundle) {
        bundle = PAGES[path]!().then((module) => module.default as PageBundle);
        // A failed download must not stay cached, or the page could never load again.
        bundle.catch(() => bundles.delete(path));
        bundles.set(path, bundle);
    }

    return bundle;
}

const localizedPages = new WeakMap<PageBundle, Page>();

export function pageOf(bundle: PageBundle): Page {
    if (!isEnglish() || !bundle.english) {
        return bundle.page;
    }

    let page = localizedPages.get(bundle);

    if (!page) {
        page = localizePage(bundle.page, bundle.english);
        localizedPages.set(bundle, page);
    }

    return page;
}

interface PageLink {
    path: string;
    title: string;
}

export function neighbours(path: string): { previous?: PageLink; next?: PageLink } {
    const position = index.order.indexOf(path);

    const link = (target: string | undefined): PageLink | undefined =>
        target ? { path: target, title: titleOf(target) } : undefined;

    return {
        previous: position > 0 ? link(index.order[position - 1]) : undefined,
        next: position >= 0 ? link(index.order[position + 1]) : undefined,
    };
}

function findNode(nodes: NavNode[], path: string): NavNode | undefined {
    for (const node of nodes) {
        const found = node.path === path ? node : findNode(node.children, path);

        if (found) {
            return found;
        }
    }

    return undefined;
}

/** Returns the lessons right under a page. */
export const lessonsUnder = (path: string): NavNode[] => findNode(nav(), path)?.children ?? [];

export function ancestors(path: string): NavNode[] {
    const result: NavNode[] = [];
    const parts = path.split("/");

    for (let i = 1; i < parts.length; i += 1) {
        const node = findNode(nav(), parts.slice(0, i).join("/"));

        if (node) {
            result.push(node);
        }
    }

    return result;
}

export const plainText = (runs: Run[]): string =>
    runs
        .map((run) => run.text)
        .join("")
        .replace(/\s+/g, " ")
        .trim();

/** Returns the headings of a page that readers can jump to. */
export const outlineOf = (page: Page): OutlineItem[] =>
    present(page).flatMap((block): OutlineItem[] => {
        if (block.type !== "heading" || block.level > 3 || !isListed(plainText(block.runs))) {
            return [];
        }

        return [{ id: block.id, title: plainText(block.runs), level: block.level }];
    });

/** Returns the colour of the section a page belongs to. */
export const accentOf = (path: string): string => sectionColor(index.colors[sectionOf(path)]);

export async function loadTrainerCases({ source, groups }: PracticeSet): Promise<TrainerCase[]> {
    const bundle = await loadBundle(source);

    return bundle ? trainerCasesOf(bundle.page, groups) : [];
}
