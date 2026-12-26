import { defineConfig } from "cf/config";

export default defineConfig({
    worker: {
        name: "rouxmethodvn",
        compatibilityDate: "2026-12-24",
        assets: { notFoundHandling: "404-page" },
    },
});
