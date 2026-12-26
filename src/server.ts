// Draws pages while the site is built, so readers see the text before any script runs.
import { render } from "svelte/server";
import App from "./App.svelte";
import { nextEnd } from "./lib/content/parts.ts";
import { inGrids, present } from "./lib/content/present.ts";
import { route } from "./lib/router.svelte.ts";
import { loadBundle, pagePaths } from "./lib/site.ts";

export { pagePaths };

export async function draw(path: string) {
    route.path = path;
    const initial = await loadBundle(path);
    const blocks = initial ? inGrids(present(initial.page)) : [];

    return {
        page: initial?.page,
        body: render(App, { props: { initial } }).body,
        /** Blocks the drawn page leaves for later, which its file holds as plain text. */
        rest: blocks.slice(nextEnd(blocks)),
    };
}
