import type { DisplayBlock, List, NavNode, Page, Run, SearchEntry } from "../../src/lib/content/types.ts";
import { plain } from "../../src/lib/content/runs.ts";
import { normalizeText } from "../../src/lib/text.ts";
import { parentOf } from "../../src/studio/lessons.ts";

const ALG_SEPARATOR = "  |  ";

const flat = (runs: Run[]): string => plain(runs).replace(/\s+/g, " ").trim();

const itemsOf = ({ items, children }: List): Run[][] =>
    items.flatMap((item, i) => [item, ...(children?.[i]?.items ?? [])]);

export function searchEntries(path: string, title: string, blocks: DisplayBlock[]): SearchEntry[] {
    const pageText = blocks
        .flatMap((b) => (b.type === "paragraph" ? [flat(b.runs)] : b.type === "list" ? itemsOf(b).map(flat) : []))
        .join(" ");

    const entries: SearchEntry[] = [
        {
            id: `page:${path}`,
            kind: "page",
            title,
            context: "",
            path,
            anchor: "",
            haystack: normalizeText(`${title} ${pageText}`),
        },
    ];

    const algEntry = (id: string, heading: string, caption: string, figure: FigureLike) => ({
        id: `alg:${id}`,
        kind: "alg" as const,
        title: caption ? `${heading} · ${caption}` : heading,
        context: figure.algs.map((a) => a.text).join(ALG_SEPARATOR),
        path,
        anchor: id,
        haystack: normalizeText([heading, caption, ...figure.algs.map((a) => a.alg)].filter(Boolean).join(" ")),
    });

    let heading = title;

    for (const block of blocks) {
        if (block.type === "heading") {
            heading = flat(block.runs);

            entries.push({
                id: `section:${path}#${block.id}`,
                kind: "section",
                title: heading,
                context: title,
                path,
                anchor: block.id,
                haystack: normalizeText(heading),
            });
        } else if (block.type === "gallery") {
            for (const figure of block.figures.filter((f) => f.algs.length)) {
                entries.push(algEntry(figure.id, heading, "", figure));
            }
        } else if (block.type === "figure" && block.algs.length) {
            entries.push(algEntry(block.id, heading, flat(block.title), block));
        }
    }

    return entries;
}

type FigureLike = { algs: { text: string; alg: string }[] };

export class SiteBuilder {
    readonly pages: Record<string, Page> = {};
    readonly search: SearchEntry[] = [];

    add(page: Page): void {
        this.pages[page.path] = page;
        this.search.push(...searchEntries(page.path, page.title, page.blocks));
    }
}

/** Makes the menu. A lesson sits under the one its path starts with. */
export function buildNav(pages: Record<string, Page>, menu: string[]): { nav: NavNode[]; order: string[] } {
    const nodes = new Map<string, NavNode>(
        menu.map((path) => {
            const page = pages[path];

            if (!page) {
                throw new Error(`The menu lists ${path}, which has no page`);
            }

            return [path, { path, title: page.title, children: [] }];
        }),
    );

    const roots: NavNode[] = [];

    for (const [path, node] of nodes) {
        const parent = nodes.get(parentOf(path));

        if (parent) {
            parent.children.push(node);
        } else {
            roots.push(node);
        }
    }

    const order: string[] = [];

    const visit = (node: NavNode) => {
        order.push(node.path);
        node.children.forEach(visit);
    };

    roots.forEach(visit);

    return { nav: roots, order };
}
