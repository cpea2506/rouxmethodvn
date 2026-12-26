import type { BunPlugin, OnLoadResult } from "bun";
import { basename, dirname, resolve } from "node:path";
import { compile, compileModule, preprocess } from "svelte/compiler";
import { compileFile, scss } from "./scss-preprocess.js";

const VIRTUAL = "bun-svelte";
const SCSS = "scss";
const hash = (content: string) => Bun.hash(content, 5381).toString(36);

/**
 * Compiles Svelte components and runes modules with SCSS styles. It stands in for
 * bun-plugin-svelte, which has no preprocess hook, so `<style lang="scss">` could not be used.
 */
export function sveltePlugin({ development = false } = {}): BunPlugin {
    const styles = new Map<string, { sourcePath: string; source: string }>();

    return {
        name: "svelte-scss",
        setup(builder) {
            const { target } = builder.config ?? {};

            const forced =
                target === "browser" ? "client" : target === "node" || target === "bun" ? "server" : undefined;

            const sideOf = (args: object) => forced ?? ("side" in args ? (args.side as "client" | "server") : "server");

            builder
                .onLoad({ filter: /\.svelte$/ }, async ({ path, ...rest }) => {
                    const source = await Bun.file(path).text();

                    const { code } = source.includes('lang="scss"')
                        ? await preprocess(source, [scss()], { filename: path })
                        : { code: source };

                    const generate = sideOf(rest);
                    const isHot = Boolean((rest as { hmr?: boolean }).hmr ?? process.env.NODE_ENV !== "production");

                    const { js, css } = compile(code, {
                        css: "external",
                        generate,
                        dev: development,
                        hmr: isHot,
                        filename: path,
                        cssHash: ({ css }) => `svelte-${hash(css)}`,
                    });

                    let contents = js.code;

                    if (css?.code && generate !== "server") {
                        const name = `${VIRTUAL}:${basename(path)}-${hash(path)}-style.css`;

                        styles.set(name, { sourcePath: path, source: css.code });
                        contents += `\nimport "${name}";`;
                    }

                    return { contents, loader: "ts" } satisfies OnLoadResult;
                })
                .onLoad({ filter: /\.svelte\.[tj]s$/ }, async ({ path, ...rest }) => {
                    const source = await Bun.file(path).text();

                    const text = path.endsWith(".ts")
                        ? await new Bun.Transpiler({ loader: "ts", target }).transform(source)
                        : source;

                    const result = compileModule(text, {
                        dev: development,
                        generate: sideOf(rest),
                        filename: path,
                    });

                    return { contents: result.js.code, loader: "js" };
                })
                .onResolve({ filter: new RegExp(`^${VIRTUAL}:`) }, ({ path }) => ({
                    path,
                    namespace: VIRTUAL,
                }))
                .onLoad({ filter: /\.css$/, namespace: VIRTUAL }, ({ path }) => {
                    const style = styles.get(path);

                    if (!style) {
                        throw new Error(`Missing virtual stylesheet ${path}`);
                    }

                    styles.delete(path);

                    return { contents: style.source, loader: "css", watchFiles: [style.sourcePath] };
                })
                // Stylesheets go through a virtual namespace like component styles, which is the only
                // form the dev server accepts for CSS that a script imports.
                .onResolve({ filter: /\.scss$/ }, ({ path, importer }) => ({
                    path: `${resolve(dirname(importer), path)}.css`,
                    namespace: SCSS,
                }))
                .onLoad({ filter: /\.scss\.css$/, namespace: SCSS }, ({ path }) => {
                    const { css, files } = compileFile(path.slice(0, -".css".length));

                    return { contents: css, loader: "css", watchFiles: files };
                });
        },
    };
}

export default sveltePlugin({ development: true });
