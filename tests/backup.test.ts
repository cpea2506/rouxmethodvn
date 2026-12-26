import { afterEach, expect, spyOn, test } from "bun:test";
import { backUp } from "../src/studio/server/backup.ts";

const SOURCE = { account: "a", database: "d", token: "t" };
const DUMP = "https://files.example.com/dump";

let asked: ReturnType<typeof spyOn<typeof globalThis, "fetch">> | undefined;

/** Answers one request after the other. */
function answerWith(...answers: Response[]): void {
    asked = spyOn(globalThis, "fetch").mockImplementation(
        Object.assign(async () => answers.shift() ?? Response.error(), { preconnect: () => undefined }),
    );
}

const state = (result: object, status = 200) => Response.json({ result }, { status });

afterEach(() => asked?.mockRestore());

test("waits for the copy and stores it by its day", async () => {
    const stored = new Map<string, string>();

    answerWith(
        state({ at_bookmark: "1" }),
        state({ at_bookmark: "1", status: "active" }),
        state({ at_bookmark: "1", status: "complete", result: { signed_url: DUMP } }),
        new Response("CREATE TABLE lessons;"),
    );

    const store = {
        put: async (name: string, body: ReadableStream | null) => stored.set(name, await new Response(body).text()),
    };

    expect(await backUp(SOURCE, store, "2026-12-27", 0)).toBe("2026-12-27.sql");
    expect(stored.get("2026-12-27.sql")).toBe("CREATE TABLE lessons;");
    expect(asked?.mock.calls.at(-1)?.[0]).toBe(DUMP);
});

test.each([
    ["the token is refused", [state({}, 403)]],
    ["the export fails", [state({ error: "busy" })]],
    ["the file is gone", [state({ result: { signed_url: DUMP } }), new Response("", { status: 404 })]],
])("stores nothing when %s", async (_, answers) => {
    let puts = 0;

    answerWith(...answers);
    const work = backUp(SOURCE, { put: async () => (puts += 1) }, "2026-12-27", 0);

    // Told by hand, since the matcher for rejections is not typed as a promise.
    expect(await work.then(() => "", String)).toContain("No backup");
    expect(puts).toBe(0);
});
