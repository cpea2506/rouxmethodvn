import { mount } from "svelte";
import "./styles/app.scss";
import App from "./App.svelte";
import { keepPages } from "./lib/keep-pages.ts";
import { route } from "./lib/router.svelte.ts";
import { startScrollMemory } from "./lib/scroll.ts";
import { loadBundle } from "./lib/site.ts";

const target = document.getElementById("app");

if (!target) {
    throw new Error("Missing #app mount point");
}

// The page file already shows the text, so it stays until the same page can take its place.
const initial = await loadBundle(route.path).catch(() => undefined);

// The page asks for its place while it is made, so the memory starts first.
startScrollMemory();
target.replaceChildren();
mount(App, { target, props: { initial } });
delete document.documentElement.dataset.waiting;
keepPages();
