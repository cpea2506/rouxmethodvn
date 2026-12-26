import { fileURLToPath } from "node:url";
import js from "@eslint/js";
import stylistic from "@stylistic/eslint-plugin";
import prettier from "eslint-config-prettier/flat";
import svelte from "eslint-plugin-svelte";
import { defineConfig, globalIgnores, includeIgnoreFile } from "eslint/config";
import globals from "globals";
import ts from "typescript-eslint";
import svelteConfig from "./svelte.config.js";

export default defineConfig(
    includeIgnoreFile(fileURLToPath(new URL(".gitignore", import.meta.url))),
    globalIgnores(["src/content/"]),
    js.configs.recommended,
    ts.configs.recommendedTypeChecked,
    svelte.configs.recommended,
    prettier,
    svelte.configs.prettier,
    {
        languageOptions: {
            globals: { ...globals.browser, ...globals.node },
            parserOptions: {
                projectService: true,
                tsconfigRootDir: import.meta.dirname,
                extraFileExtensions: [".svelte"],
            },
        },
        linterOptions: { reportUnusedDisableDirectives: "error" },
        plugins: { "@stylistic": stylistic },
        rules: {
            // Prettier keeps blank lines but never adds them.
            "@stylistic/padding-line-between-statements": [
                "error",
                { blankLine: "always", prev: "*", next: ["return", "multiline-block-like", "multiline-const"] },
                { blankLine: "always", prev: ["const", "let", "multiline-block-like"], next: "*" },
                {
                    blankLine: "any",
                    prev: ["singleline-const", "singleline-let"],
                    next: ["singleline-const", "singleline-let"],
                },
                { blankLine: "any", prev: "case", next: ["case", "default"] },
            ],
            "@stylistic/lines-between-class-members": ["error", "always", { exceptAfterSingleLine: true }],
            eqeqeq: ["error", "always", { null: "ignore" }],
            "@typescript-eslint/no-unused-vars": ["error", { ignoreRestSiblings: true }],
            // The local database answers at once but has the same shape as the one on Cloudflare.
            "@typescript-eslint/require-await": "off",
            // Lists are redrawn in place on purpose, so a cube keeps its position when the language changes.
            "svelte/require-each-key": "off",
            // Svelte drops a plain space at the end of a block, so it is written as text.
            "svelte/no-useless-mustaches": "off",
        },
    },
    {
        files: ["**/*.svelte", "**/*.svelte.ts"],
        languageOptions: { parserOptions: { parser: ts.parser, svelteConfig } },
    },
    {
        // ProseMirror types node attributes as `any`, and only svelte-check knows the types of components.
        files: ["src/studio/**", "**/*.svelte"],
        ignores: ["src/studio/server/**", "src/studio/shared/**"],
        rules: {
            "@typescript-eslint/no-unsafe-argument": "off",
            "@typescript-eslint/no-unsafe-assignment": "off",
            "@typescript-eslint/no-unsafe-call": "off",
            "@typescript-eslint/no-unsafe-member-access": "off",
            "@typescript-eslint/no-unsafe-return": "off",
        },
    },
    {
        files: ["**/*.js"],
        extends: [ts.configs.disableTypeChecked],
        languageOptions: { parserOptions: { projectService: false } },
    },
);
