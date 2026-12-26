import { afterAll, beforeAll, expect, spyOn, test } from "bun:test";
import { personOf, type Gate } from "../src/studio/server/access.ts";

const gate: Gate = { team: "https://team.example", audience: "studio" };

const ALGORITHM = {
    name: "RSASSA-PKCS1-v1_5",
    hash: "SHA-256",
    modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]),
};

const makeKeys = (): Promise<CryptoKeyPair> => crypto.subtle.generateKey(ALGORITHM, true, ["sign", "verify"]);
const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
const soon = () => Math.floor(Date.now() / 1000) + 60;

const own = await makeKeys();
const other = await makeKeys();
const fetched = spyOn(globalThis, "fetch");

beforeAll(async () => {
    const jwk = await crypto.subtle.exportKey("jwk", own.publicKey);

    fetched.mockImplementation((async () =>
        Response.json({ keys: [{ ...jwk, kid: "one" }] })) as unknown as typeof fetch);
});
afterAll(() => fetched.mockRestore());

async function requestWith(
    changes: object = {},
    { keys = own, head = {} }: { keys?: CryptoKeyPair; head?: object } = {},
): Promise<Request> {
    const pass = { iss: gate.team, aud: ["studio"], exp: soon(), email: "An@Example.com" };
    const signed = `${encode({ alg: "RS256", kid: "one", ...head })}.${encode({ ...pass, ...changes })}`;
    const bytes = await crypto.subtle.sign(ALGORITHM.name, keys.privateKey, new TextEncoder().encode(signed));
    const token = `${signed}.${Buffer.from(bytes).toString("base64url")}`;

    return new Request("https://studio.example/api/me", {
        headers: { "Cf-Access-Jwt-Assertion": token },
    });
}

test("a signed-in person is known by email", async () => {
    expect(await personOf(await requestWith(), gate)).toBe("an@example.com");
});

test("a request without a valid pass is nobody", async () => {
    const requests = [
        new Request("https://studio.example/api/me"),
        new Request("https://studio.example/", { headers: { "Cf-Access-Jwt-Assertion": "a.b.c" } }),
        await requestWith({ exp: soon() - 120 }),
        await requestWith({ nbf: soon() + 60 }),
        await requestWith({ aud: ["another"] }),
        await requestWith({ iss: "https://evil.example" }),
        await requestWith({}, { keys: other }),
        await requestWith({}, { head: { alg: "none" } }),
        await requestWith({}, { head: { kid: "two" } }),
        // Passes of services carry no email address.
        await requestWith({ email: undefined }),
    ];

    const errors = spyOn(console, "error").mockImplementation(() => undefined);

    for (const request of requests) {
        expect(await personOf(request, gate)).toBeUndefined();
    }

    errors.mockRestore();
});

test("nobody gets in before the sign-in is set up", async () => {
    expect(await personOf(await requestWith(), { team: "", audience: "" })).toBeUndefined();
});

test("unknown keys do not ask for the keys each time", async () => {
    const before = fetched.mock.calls.length;

    await personOf(await requestWith({}, { head: { kid: "three" } }), gate);
    await personOf(await requestWith({}, { head: { kid: "four" } }), gate);
    expect(fetched.mock.calls.length).toBe(before);
});
