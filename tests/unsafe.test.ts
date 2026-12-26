import { expect, test } from "bun:test";
import { unsafeName, unsafeText } from "../scripts/unsafe.ts";

// Written in two parts, because the check reads this file as well.
const joined = (...parts: string[]) => parts.join("");

test.each([
    "content/vi/fb.md",
    "src/content/app/index.json",
    ".env",
    "scripts/.env.local",
    ".dev.vars",
    "keys/site.pem",
    "studio.sqlite-wal",
    "backup.zip",
    ".envrc",
    ".env-local",
    "prod.env",
    "keys/service-account.json",
    "backup.sql",
])("keeps out the file %s", (name) => {
    expect(unsafeName(name)).toBeDefined();
});

test.each([
    "src/lib/content/types.ts",
    "scripts/content/format.ts",
    "src/environment.ts",
    "migrations/0001_lessons.sql",
])("lets in the file %s", (name) => {
    expect(unsafeName(name)).toBeUndefined();
});

test.each([
    joined("-----BEGIN ", "PRIVATE KEY-----"),
    joined("ghp", "_abcdefghijklmnopqrstuvwxyz0123456789"),
    joined("const token", ' = "abcdefghijklmnop1234"'),
    joined("CLOUDFLARE_API_TOKEN", ' = "abcdefghijklmnop1234"'),
    joined("apiToken", ': "abcdefghijklmnop1234"'),
    joined("clientSecret", ": 'abcdefghijklmnop1234'"),
    joined("DEPLOY_HOOK", "=abcdefghijklmnop1234"),
    joined("  password", ": abcdefghijklmnop1234"),
    joined("Authorization: Bearer", " abcdefghijklmnop1234"),
    joined("npm", "_abcdefghijklmnopqrstuvwxyz0123456789"),
    joined("STUDIO_DATABASE", "=01234567-89ab-cdef-0123-456789abcdef"),
    joined("https://api.cloudflare.com/client/v4/workers/builds/deploy", "_hooks/0123456789abcdef"),
])("finds what gives something away, case %#", (line) => {
    expect(unsafeText(line)).toBeDefined();
});

test.each([
    '"packageManager": "bun@1.5.0",',
    "uses: actions/checkout@v4",
    'import js from "@eslint/js";',
    "const token = await sign(claims);",
    "    token: ReturnType<typeof setTimeout>;",
    "STUDIO_DATABASE=",
    'token: "{ team, audience }"',
])("leaves %s alone", (line) => {
    expect(unsafeText(line)).toBeUndefined();
});
