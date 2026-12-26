// Writes one HTML file per page, with its text and what search engines and link previews read.
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { BuildMetafile } from "bun";
import type { Shown } from "../src/lib/content/present.ts";
import { plain } from "../src/lib/content/runs.ts";
import type { SiteContent } from "../src/lib/content/settings.ts";
import type { DisplayBlock, FigureData, Page } from "../src/lib/content/types.ts";
import { messages } from "../src/lib/messages.ts";
import { stemOf } from "./content/english.ts";
import { readPublished, revisionsOf, settingsOf } from "./content/published.ts";
import { policyOf } from "./policy.ts";
import { sveltePlugin } from "./svelte-plugin.ts";

/** Where the site is published, which link previews and the sitemap need. */
export const SITE_URL = new URL(process.env.SITE_URL || "https://rouxmethodvn.vi-n.workers.dev/").href;

const DIST = "./dist";
const SHARE_PICTURE = "share.png";
/** Longest description that search engines show whole. */
const MAX_DESCRIPTION = 160;

type Server = typeof import("../src/server.ts");

/** Loads the site for drawing outside a browser, which some modules ask questions on loading. */
async function loadServer(): Promise<Server> {
    const folder = mkdtempSync(join(tmpdir(), "rouxmethodvn-"));
    const nothing = () => undefined;

    Object.assign(globalThis, {
        window: { addEventListener: nothing },
        document: { baseURI: SITE_URL, documentElement: { dataset: {} } },
        location: new URL(SITE_URL),
        matchMedia: () => ({ matches: false }),
    });
    Object.defineProperty(globalThis, "navigator", { value: { language: "vi", userAgent: "" } });

    try {
        await Bun.build({
            entrypoints: ["./src/server.ts"],
            outdir: folder,
            target: "bun",
            plugins: [sveltePlugin()],
        });

        return (await import(join(folder, "server.js"))) as Server;
    } finally {
        rmSync(folder, { recursive: true, force: true });
    }
}

const textOf = (block: DisplayBlock): string => {
    if (block.type === "paragraph") {
        return plain(block.runs);
    }

    return block.type === "list" ? block.items.map(plain).join(" ") : "";
};

const figureLines = ({ title, algs }: FigureData): string[] => [plain(title), ...algs.map(({ text }) => text)];

function linesOf(block: Shown): string[] {
    switch (block.type) {
        case "gallery":
            return block.figures.flatMap(figureLines);
        case "figure":
            return figureLines(block);
        case "list":
            return block.items.flatMap((item, i) => [plain(item), ...(block.children?.[i]?.items ?? []).map(plain)]);
        case "outline":
            return block.items.flatMap((item) => [
                plain(item.runs),
                ...("children" in item ? item.children.items.map(plain) : []),
            ]);
        case "moves":
        case "note":
            return block.lines.map(plain);
        default:
            return "runs" in block ? [plain(block.runs)] : [];
    }
}

/** Writes the end of a long page as text alone, which the scripts replace with the cubes. */
export function restOf(blocks: Shown[]): string {
    const parts = blocks.flatMap((block) => {
        const id = "id" in block ? ` id="${Bun.escapeHTML(block.id)}"` : "";

        const lines = linesOf(block)
            .filter((line) => line.trim())
            .map(Bun.escapeHTML);

        if (block.type === "heading") {
            return [`<h${block.level}${id}>${lines[0]}</h${block.level}>`];
        }

        return lines.length ? [`<p${id}>${lines.join("<br>")}</p>`] : [];
    });

    return parts.length ? `<div class="rest">${parts.join("")}</div>` : "";
}

/** Adds the end of the page and drops the comments, which only a page that is taken over needs. */
function withRest(body: string, rest: string): string {
    let isPlaced = false;

    return new HTMLRewriter()
        .on("ul.lessons, nav.pager", {
            element(element) {
                if (!isPlaced) {
                    element.before(rest, { html: true });
                    isPlaced = true;
                }
            },
        })
        .transform(body.replace(/<!--[\s\S]*?-->/g, ""));
}

export function descriptionOf(page: Page): string | undefined {
    const text = page.blocks.map(textOf).join(" ").replace(/\s+/g, " ").trim();

    if (text.length <= MAX_DESCRIPTION) {
        return text || undefined;
    }

    return `${text.slice(0, MAX_DESCRIPTION - 1).replace(/\s+\S*$/, "")}…`;
}

/** Returns the scripts a page needs at once, so the browser fetches them side by side. */
function scriptsOf({ outputs }: BuildMetafile, path: string): string[] {
    const input = `src/content/app/pages/${stemOf(path)}.json`;
    const found = Object.entries(outputs).find(([, { inputs }]) => input in inputs)?.[0];
    const entry = Object.entries(outputs).find(([, { entryPoint }]) => entryPoint)?.[0];
    const isStatic = (kind: string) => kind === "import-statement";

    const scripts = [found, entry].flatMap((file) =>
        file
            ? [file, ...(outputs[file]?.imports ?? []).filter(({ kind }) => isStatic(kind)).map((each) => each.path)]
            : [],
    );

    return [...new Set(scripts)].filter((file) => file.endsWith(".js"));
}

interface PageFile {
    /** Missing for the page for errors, which has no address of its own. */
    path?: string;
    title?: string;
    description?: string;
    body?: string;
    scripts?: string[];
}

const addressOf = (path: string) => SITE_URL + (path ? `${encodeURI(path)}/` : "");

export function fill(template: string, site: SiteContent, { path, title, description, body, scripts }: PageFile) {
    const fullTitle = title ? `${title} · ${site.name}` : site.name;

    const set = (value: string) => ({
        element: (element: HTMLRewriterTypes.Element) => void element.setAttribute("content", value),
    });

    const head = [
        ...(path === undefined
            ? []
            : [
                  `<link rel="canonical" href="${addressOf(path)}" />`,
                  `<meta property="og:url" content="${addressOf(path)}" />`,
              ]),
        `<meta property="og:image" content="${SITE_URL}${SHARE_PICTURE}" />`,
        '<meta property="og:image:width" content="1200" />',
        '<meta property="og:image:height" content="630" />',
        ...(scripts ?? []).map((file) => `<link rel="modulepreload" crossorigin href="${file}" />`),
    ];

    return new HTMLRewriter()
        .on("title", { element: (element) => void element.setInnerContent(fullTitle) })
        .on('meta[property="og:site_name"]', set(site.name))
        .on('meta[property="og:title"]', set(fullTitle))
        .on('meta[name="description"], meta[property="og:description"]', set(description ?? site.description))
        .on("head", { element: (element) => void element.append(head.join("\n"), { html: true }) })
        .on("#app", {
            element: (element) => void element.setInnerContent(body ?? "", { html: true }),
        })
        .transform(template);
}

export async function writePages(metafile: BuildMetafile): Promise<number> {
    const template = await Bun.file(`${DIST}/index.html`).text();
    const published = readPublished();
    const { contact, practice, site } = settingsOf(published.settings);
    const { draw, pagePaths } = await loadServer();
    const pages: (PageFile & { path: string })[] = [];
    const missing = published.lessons.filter(({ path }) => !pagePaths.includes(path));

    if (missing.length) {
        throw new Error(`No page for ${missing.map(({ path }) => path).join(", ")}`);
    }

    for (const path of ["", ...pagePaths]) {
        const { page, body, rest } = await draw(path);

        pages.push({
            path,
            title: page?.title,
            description: page && descriptionOf(page),
            body: withRest(body, restOf(rest)),
            scripts: scriptsOf(metafile, path),
        });
    }

    // These two open with a movement or a random case, so their text comes with the scripts.
    pages.push({ path: "practice", title: practice.title.vi });
    pages.push({ path: "contact", title: contact.title.vi });

    const addresses = pages.map(({ path }) => `  <url><loc>${addressOf(path)}</loc></url>`);

    // Every reader has favourites of their own, and the other page only stands in without internet.
    pages.push({ path: "favourites", title: messages.vi.navFavourites }, { path: "offline" });

    for (const page of pages) {
        mkdirSync(`${DIST}/${page.path}`, { recursive: true });
        await Bun.write(`${DIST}/${page.path}/index.html`, fill(template, site, page));
    }

    // Cloudflare shows this file for an address that does not exist, however deep it is.
    await Bun.write(`${DIST}/404.html`, fill(template, site, {}));

    // Studio asks for this file from its own address, to tell when a page is online.
    await Bun.write(`${DIST}/release.json`, JSON.stringify(revisionsOf(published)));

    // A chunk or a picture changes its name with its content, so a browser may keep it for good.
    await Bun.write(
        `${DIST}/_headers`,
        `/*
  Content-Security-Policy: ${policyOf(template, { isFramed: true })}
  Referrer-Policy: strict-origin-when-cross-origin
  X-Content-Type-Options: nosniff
  Permissions-Policy: camera=(), microphone=(), geolocation=()
/chunk-*
  Cache-Control: public, max-age=31536000, immutable
/*.webp
  Cache-Control: public, max-age=31536000, immutable
/release.json
  Access-Control-Allow-Origin: *
  Cache-Control: no-store
`,
    );

    await Bun.write(
        `${DIST}/sitemap.xml`,
        `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${addresses.join("\n")}
</urlset>
`,
    );
    await Bun.write(`${DIST}/${SHARE_PICTURE}`, Bun.file(`./src/${SHARE_PICTURE}`));

    return pages.length;
}
