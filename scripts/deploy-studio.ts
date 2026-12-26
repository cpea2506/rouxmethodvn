// Builds Studio for the web and puts it on Cloudflare. `--dry-run` only checks the build.
import { mkdirSync, rmSync } from "node:fs";
import cf from "cf/package.json" with { type: "json" };
import siteConfig from "../cloudflare.config.ts";
import { SITE_URL } from "./build-pages.ts";
import { writeFonts } from "./font-files.ts";
import { policyOf } from "./policy.ts";
import { setting } from "./studio-settings.ts";
import { sveltePlugin } from "./svelte-plugin.ts";

/** A folder of its own, because the site is deployed from the root of the project. */
const FOLDER = "./dist-studio";
const OUTPUT = `${FOLDER}/.cloudflare/output/v1`;
const WORKER = `${OUTPUT}/workers/default`;

const text = (value: string) => ({ type: "text", value });

const configOf = (policy: string) => ({
    name: "rouxmethodvn-studio",
    compatibilityDate: siteConfig.worker.compatibilityDate,
    // Versions have addresses of their own, which the sign-in would not guard.
    previewUrls: false,
    env: {
        DB: { type: "d1", id: setting("STUDIO_DATABASE") },
        ASSETS: { type: "assets" },
        SITE: text(SITE_URL),
        TEAM: text(setting("STUDIO_TEAM")),
        AUDIENCE: text(setting("STUDIO_AUDIENCE")),
        POLICY: text(policy),
        DEPLOY_HOOK: { type: "secret" },
        BACKUPS: { type: "r2", name: "rouxmethodvn-backups" },
        ACCOUNT: text(setting("STUDIO_ACCOUNT")),
        DATABASE: text(setting("STUDIO_DATABASE")),
        BACKUP_TOKEN: { type: "secret" },
    },
    // Every Sunday night in Vietnam.
    triggers: [{ type: "scheduled", schedule: "0 18 * * 0" }],
    assets: {
        notFoundHandling: "single-page-application",
        runWorkerFirst: true,
    },
    manifest: {
        type: "complete",
        mainModule: "worker.js",
        modules: { "worker.js": { type: "esm" } },
    },
});

rmSync(FOLDER, { recursive: true, force: true });
mkdirSync(WORKER, { recursive: true });

const results = await Promise.all([
    Bun.build({
        entrypoints: ["./src/studio/index.html"],
        outdir: `${WORKER}/assets/studio`,
        minify: true,
        splitting: true,
        plugins: [sveltePlugin()],
    }),
    Bun.build({
        entrypoints: ["./src/studio/server/worker.ts"],
        outdir: `${WORKER}/bundle`,
        target: "browser",
    }),
]);

for (const message of results.flatMap(({ logs }) => logs)) {
    console.log(message);
}

await writeFonts(`${WORKER}/assets/studio`);

// Every lesson has an address in Studio, and all of them open the one page at the root.
const page = Bun.file(`${WORKER}/assets/studio/index.html`);
// Studio asks the site itself when a page is online.
const policy = policyOf(await page.text(), { connect: [new URL(SITE_URL).origin], isFramed: false });

await Bun.write(`${WORKER}/assets/index.html`, page);
await page.delete();
await Bun.write(`${WORKER}/worker.config.json`, JSON.stringify(configOf(policy), null, 2));
await Bun.write(
    `${OUTPUT}/config.json`,
    JSON.stringify({
        producer: { name: "cf", version: cf.version },
        buildContext: { isPreview: false },
    }),
);

const deploy = Bun.spawn(["bunx", "cf", "deploy", "--prebuilt", ...process.argv.slice(2)], {
    cwd: FOLDER,
    stdio: ["inherit", "inherit", "inherit"],
});

process.exit(await deploy.exited);
