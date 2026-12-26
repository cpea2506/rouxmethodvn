// Checks which websites a lesson may show.
import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openLocal, type LocalDatabase } from "../scripts/content/local-database.ts";
import { sampleLessons, samplePictures, sampleSettings } from "../scripts/content/sample.ts";
import { frameOf } from "../src/lib/content/embeds.ts";
import { playerOf } from "../src/studio/embed.ts";
import type { Lesson } from "../src/studio/lessons.ts";
import { answer } from "../src/studio/server/api.ts";
import { letsShow } from "../src/studio/server/embeds.ts";

const OWNER = "owner@example.com";
const SITE = new URL("https://roux.test/");
const NEW = "https://new.test/tool";

let folder = "";
let db: LocalDatabase;
let web: ReturnType<typeof spyOn<typeof globalThis, "fetch">>;

beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "roux-"));
    db = openLocal(join(folder, "lessons.sqlite"), OWNER, () => ({
        lessons: sampleLessons,
        settings: sampleSettings,
        pictures: samplePictures,
    }));
    web = spyOn(globalThis, "fetch").mockImplementation((() =>
        Promise.resolve(new Response("ok"))) as unknown as typeof fetch);
});

afterEach(() => {
    web.mockRestore();
    db.sqlite.close();
    rmSync(folder, { recursive: true, force: true });
});

async function ask<T>(path: string, body?: unknown, email = OWNER): Promise<T> {
    const request = new Request(`http://studio.test/api/${path}`, {
        ...(body === undefined
            ? {}
            : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    });

    const response = await answer(request, { db, email, site: SITE.href, rebuild: async () => undefined });

    return (await response.json()) as T;
}

async function saveWith(src: string) {
    const lesson = await ask<Lesson>("lesson?path=oh");

    lesson.blocks.push({ type: "embed", src, openUrl: "" });

    return ask<{ failure?: string }>("save", { lesson, isForced: false });
}

test.each([
    [{}, true],
    [{ "x-frame-options": "DENY" }, false],
    [{ "x-frame-options": "sameorigin" }, false],
    [{ "content-security-policy": "default-src 'self'" }, true],
    [{ "content-security-policy": "default-src 'self'; frame-ancestors 'none'" }, false],
    [{ "content-security-policy": "frame-ancestors 'self' https://other.test" }, false],
    [{ "content-security-policy": "frame-ancestors https://roux.test" }, true],
    [{ "content-security-policy": "frame-ancestors" }, false],
    [{ "content-security-policy": "frame-ancestors *", "x-frame-options": "DENY" }, true],
] as [Record<string, string>, boolean][])("reads who may show a website from %p", (headers, isAllowed) => {
    expect(letsShow(new Headers(headers), SITE)).toBe(isAllowed);
});

test("a link to a video leads to its player", () => {
    expect(playerOf("https://youtu.be/QvSRRjH1_t4")).toBe("https://www.youtube.com/embed/QvSRRjH1_t4");
    expect(playerOf(NEW)).toBeUndefined();
});

test("a frame never opens an address that can hold a script", () => {
    expect(frameOf(NEW)).toMatchObject({ src: NEW, title: "new.test" });
    expect(() => frameOf("javascript:alert(1)")).toThrow();
    expect(() => frameOf("data:text/html,x")).toThrow();
});

test("any website that allows it can be shown, by an editor too", async () => {
    expect(await ask<object>("embed", { address: NEW }, "writer@example.com")).toEqual({ address: NEW });
    expect((await saveWith(NEW)).failure).toBeUndefined();
});

test.each([
    "http://new.test/",
    "https://localhost/",
    "https://127.0.0.1/",
    "https://[::1]/",
    "https://router/",
    "https://localhost./",
    "https://roux.test./fb",
    "https://roux.test/fb",
    "https://studio.test/",
    "https://name@new.test/",
    "javascript:alert(1)",
])("never asks for or keeps %s", async (address) => {
    expect(await ask<object>("embed", { address })).toMatchObject({ failure: "embedAddress" });
    expect(web).not.toHaveBeenCalled();
    expect((await saveWith(address)).failure).toMatch(/^(embedAddress|invalid)$/);
});

test("tells why a website cannot be shown", async () => {
    web.mockResolvedValueOnce(new Response("", { headers: { "x-frame-options": "DENY" } }));
    expect(await ask<object>("embed", { address: NEW })).toMatchObject({ failure: "embedClosed" });
    web.mockResolvedValueOnce(new Response("", { status: 404 }));
    expect(await ask<object>("embed", { address: NEW })).toMatchObject({ failure: "embedSilent" });
    web.mockRejectedValueOnce(new Error("no answer"));
    expect(await ask<object>("embed", { address: NEW })).toMatchObject({ failure: "embedSilent" });
});

test("checks where a website leads before going there", async () => {
    const leadingTo = (location: string) => new Response("", { status: 302, headers: { location } });

    web.mockResolvedValueOnce(leadingTo("/moved"));
    expect(await ask<object>("embed", { address: NEW })).toEqual({ address: "https://new.test/moved" });
    web.mockClear();
    web.mockResolvedValueOnce(leadingTo("https://127.0.0.1/"));
    expect(await ask<object>("embed", { address: NEW })).toMatchObject({ failure: "embedAddress" });
    expect(web).toHaveBeenCalledTimes(1);
});
