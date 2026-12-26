// Saves the way Studio does, against a server that answers what each test needs.
import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { sveltePlugin } from "../scripts/svelte-plugin.ts";
import type { Session } from "../src/studio/session.svelte.ts";

const SETTING = { path: "site", version: "1", content: { name: "Old" } };

let make: () => Session;

/** The parts of a browser that Studio's modules ask for while they load. */
const BROWSER = {
    window: { addEventListener: () => undefined },
    document: { documentElement: { style: {} }, baseURI: "http://localhost/" },
    location: new URL("http://localhost/"),
};

const realFetch = globalThis.fetch;

interface Sent {
    isForced: boolean;
    setting: typeof SETTING;
}

let sent: Sent[] = [];
let answer: () => Response | Promise<Response>;

function reply(address: string, init?: RequestInit): Response | Promise<Response> {
    if (init?.method === "POST") {
        sent.push(JSON.parse(init.body as string) as Sent);

        return answer();
    }

    return Response.json(address.startsWith("/api/setting?") ? SETTING : []);
}

const saved = (): Response => Response.json({ version: "2" });
const refused = (failure: string): Response => Response.json({ failure }, { status: 409 });

beforeAll(async () => {
    await Bun.plugin(sveltePlugin());
    Object.defineProperty(globalThis, "navigator", { value: { language: "vi", userAgent: "" }, configurable: true });
    Object.assign(globalThis, {
        fetch: (address: string, init?: RequestInit) => Promise.resolve(reply(String(address), init)),
        ...BROWSER,
    });

    const module = await import("../src/studio/session.svelte.ts");

    make = () => new module.Session();
});

// Every test file shares these, and the others expect to run without a browser.
afterAll(() => {
    for (const name of Object.keys(BROWSER)) {
        Reflect.deleteProperty(globalThis, name);
    }

    globalThis.fetch = realFetch;
});

beforeEach(() => {
    sent = [];
    answer = saved;
});

async function opened(): Promise<Session> {
    const session = make();

    await session.run(() => session.load("site"));

    return session;
}

const rename = ({ form }: Session, name: string): void => form.change({ ...form.content, name }, "name");

test("sends a change once and is clean after it", async () => {
    const session = await opened();

    await session.save();
    expect(sent).toHaveLength(0);

    rename(session, "New");
    expect(session.isDirty).toBe(true);
    await session.save();
    expect(sent[0]?.setting.content.name).toBe("New");
    expect(session.isDirty).toBe(false);
    await session.save();
    expect(sent).toHaveLength(1);
});

test("keeps the change when the server fails, and says so", async () => {
    const session = await opened();

    rename(session, "New");
    answer = () => refused("server");
    await session.save();
    expect([session.isDirty, session.alert?.key, session.isBusy]).toEqual([true, "failedServer", false]);
});

test("asks before it writes over the change of somebody else", async () => {
    const session = await opened();

    rename(session, "New");
    answer = () => refused("changed");
    await session.save();
    expect([session.isStale, session.isDirty]).toEqual([true, true]);

    answer = saved;
    await session.save();
    expect(sent).toHaveLength(1);

    await session.save(true);
    expect([sent.at(-1)?.isForced, session.isStale, session.isDirty]).toEqual([true, false, false]);
});

test("counts what is typed while saving as not saved", async () => {
    const session = await opened();

    rename(session, "New");

    answer = () => {
        rename(session, "Newer");

        return saved();
    };

    await session.save();
    expect(session.isDirty).toBe(true);
});
