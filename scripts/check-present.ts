// Proves that drawing structure back into the pages never adds, drops or reorders any words.
import { present, type Shown } from "../src/lib/content/present.ts";
import { plain as words } from "../src/lib/content/runs.ts";
import type { DisplayBlock } from "../src/lib/content/types.ts";
import { pages } from "./site-pages.ts";

/** List markers are the only thing the shapes remove, so they are ignored on both sides. */
const normalize = (text: string) => text.replace(/[*•]/g, "").replace(/\s+/g, "");

function textOf(block: Shown): string {
    switch (block.type) {
        case "paragraph":
            return words(block.runs);
        case "label":
        case "heading":
            return words(block.runs);
        case "list":
            return block.items
                .map((item, i) => words(item) + (block.children?.[i]?.items ?? []).map(words).join(""))
                .join("");
        case "outline":
            return block.items
                .map((item) =>
                    "children" in item ? words(item.runs) + item.children.items.map(words).join("") : words(item.runs),
                )
                .join("");
        case "note":
            return block.lines.map(words).join("");
        case "result":
            return words(block.runs);
        case "moves":
            return block.lines.map(words).join("");
        default:
            return "";
    }
}

let failures = 0;
const counts: Record<string, number> = {};

for (const page of Object.values(pages)) {
    const shown = present(page);

    for (const block of shown) {
        counts[block.type] = (counts[block.type] ?? 0) + 1;
    }

    const before = normalize(page.blocks.map((block: DisplayBlock) => textOf(block)).join(""));
    const after = normalize(shown.map(textOf).join(""));

    if (before !== after) {
        failures += 1;
        console.error(`FAIL ${page.path}: text changed (${before.length} -> ${after.length})`);
    }
}

if (failures) {
    process.exit(1);
}

console.log(
    `presentation ok (${["outline", "label", "result", "moves", "note"].map((k) => `${k} ${counts[k] ?? 0}`).join(", ")})`,
);
