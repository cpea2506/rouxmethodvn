import { readdirSync, rmSync } from "node:fs";
import { basename } from "node:path";
import { writePages } from "./build-pages.ts";
import { writeFonts } from "./font-files.ts";
import { sveltePlugin } from "./svelte-plugin.ts";

const OUTPUT = "./dist";

const result = await Bun.build({
    entrypoints: ["./index.html"],
    outdir: OUTPUT,
    minify: true,
    splitting: true,
    metafile: true,
    plugins: [sveltePlugin()],
});

for (const message of result.logs) {
    console.log(message);
}

// File names change with their content, so files of older builds would pile up forever.
const built = new Set(result.outputs.map(({ path }) => basename(path)));

for (const file of readdirSync(OUTPUT)) {
    if (!built.has(file)) {
        rmSync(`${OUTPUT}/${file}`, { recursive: true });
    }
}

await writeFonts(OUTPUT);

await Bun.build({
    entrypoints: ["./src/offline.ts"],
    outdir: OUTPUT,
    minify: true,
    define: { BUILD: JSON.stringify(Bun.hash([...built].sort().join()).toString(36)) },
});

if (!result.metafile) {
    throw new Error("The build tells nothing about its files");
}

const pages = await writePages(result.metafile);

console.log(`Built ${result.outputs.length} files and ${pages} pages into dist/`);
