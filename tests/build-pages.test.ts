import { expect, test } from "bun:test";
import { descriptionOf, fill, restOf } from "../scripts/build-pages.ts";
import type { Page } from "../src/lib/content/types.ts";

const EVIL = `<img src=x onerror="alert(1)"> & Rouxer`;
const TEMPLATE = `<html><head><title></title><meta name="description" content=""></head><body><div id="app"></div></body></html>`;
const site = { name: "Site", description: "About" } as Parameters<typeof fill>[1];

test("text of a lesson stays text at the end of a page", () => {
    const html = restOf([{ type: "paragraph", runs: [{ text: EVIL }] }]);

    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
});

test("a title and a description cannot leave their place in the head", () => {
    const html = fill(TEMPLATE, site, { path: "a b", title: `</title>${EVIL}`, description: `">${EVIL}` });

    expect(html).not.toContain("</title><img");
    expect(html).not.toContain('content="">');
    expect(html).toContain("/a%20b/");
});

test("a long description ends at a word", () => {
    const page = { blocks: [{ type: "paragraph", runs: [{ text: "Roux ".repeat(60) }] }] } as unknown as Page;
    const description = descriptionOf(page) ?? "";

    expect(description.length).toBeLessThanOrEqual(160);
    expect(description).toEndWith("Roux…");
});
