import { fileURLToPath, pathToFileURL } from "node:url";
import { compile, compileString } from "sass";

const loadPaths = [fileURLToPath(new URL("../src/styles", import.meta.url))];

/**
 * Compiles a stylesheet file, shared by the global entry and the dev server.
 *
 * @param {string} path
 */
export function compileFile(path) {
    const { css, loadedUrls } = compile(path, { loadPaths });

    return { css, files: loadedUrls.map((url) => fileURLToPath(url)) };
}

/**
 * Svelte style preprocessor, because the Svelte compiler reads plain CSS only. It is plain
 * JavaScript so svelte-check can load it from `svelte.config.js` under Node.
 *
 * @returns {import("svelte/compiler").PreprocessorGroup}
 */
export function scss() {
    return {
        name: "scss",
        style({ content, attributes, filename }) {
            if (attributes.lang !== "scss") {
                return;
            }

            const { css, loadedUrls } = compileString(content, {
                loadPaths,
                url: filename ? pathToFileURL(filename) : undefined,
            });

            return { code: css, dependencies: loadedUrls.map((url) => fileURLToPath(url)) };
        },
    };
}
