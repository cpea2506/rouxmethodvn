import { localizePage, type EnglishData } from "../../src/lib/content/english.ts";
import type { PageBundle } from "../../src/lib/content/english.ts";
import type { SearchEntry } from "../../src/lib/content/types.ts";
import { searchEntries } from "./site-index.ts";

export const stemOf = (path: string): string => path.replaceAll("/", "__");

/** Collects the translated pages with their search entries. */
export function buildEnglish(bundles: PageBundle[]): EnglishData {
    const pages: EnglishData["pages"] = {};
    const search: SearchEntry[] = [];
    const algTitles: Record<string, string> = {};

    for (const { page: source, english } of bundles) {
        if (!english) {
            continue;
        }

        const page = localizePage(source, english);

        pages[source.path] = english;

        for (const found of searchEntries(source.path, page.title, page.blocks)) {
            if (found.kind === "alg") {
                algTitles[found.id] = found.title;
            } else {
                search.push(found);
            }
        }
    }

    return { pages, search, algTitles };
}
