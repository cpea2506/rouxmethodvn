// Finds out who sent a request, from the pass that Cloudflare Access adds after the sign-in.

export interface Gate {
    /** Address of the sign-in page, such as https://name.cloudflareaccess.com */
    team: string;
    /** Id of the application, so that a pass for another one of the same team does not count. */
    audience: string;
}

type Key = JsonWebKey & { kid: string };

const HEADER = "cf-access-jwt-assertion";
const ALGORITHM = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
/** Keys change every few weeks. A pass with an unknown key asks for them again, but not more often. */
const MIN_KEY_AGE = 60_000;
const MAX_KEY_AGE = 3_600_000;

let kept: { team: string; at: number; keys: Key[] } | undefined;

async function keyOf(team: string, id: string): Promise<Key | undefined> {
    const age = kept?.team === team ? Date.now() - kept.at : Infinity;
    const known = kept?.team === team ? kept.keys.find(({ kid }) => kid === id) : undefined;

    if (age < (known ? MAX_KEY_AGE : MIN_KEY_AGE)) {
        return known;
    }

    try {
        const response = await fetch(`${team}/cdn-cgi/access/certs`);

        if (!response.ok) {
            throw new Error(`The sign-in keys answer ${response.status}`);
        }

        const { keys } = (await response.json()) as { keys: Key[] };

        kept = { team, at: Date.now(), keys };

        return keys.find(({ kid }) => kid === id);
    } catch (error) {
        // Old keys stay good for weeks, so a short failure over there locks nobody out here.
        if (known) {
            return known;
        }

        throw error;
    }
}

const bytesOf = (part: string): Uint8Array<ArrayBuffer> =>
    Uint8Array.from(atob(part.replace(/-/g, "+").replace(/_/g, "/")), (each) => each.charCodeAt(0));

const read = <T>(part: string): T => JSON.parse(new TextDecoder().decode(bytesOf(part))) as T;

export async function personOf(request: Request, gate: Gate): Promise<string | undefined> {
    const [head, body, signature, ...rest] = (request.headers.get(HEADER) ?? "").split(".");

    if (!head || !body || !signature || rest.length || !gate.team || !gate.audience) {
        return undefined;
    }

    try {
        const { alg, kid } = read<{ alg: string; kid: string }>(head);
        const jwk = alg === "RS256" ? await keyOf(gate.team, kid) : undefined;

        if (!jwk) {
            return undefined;
        }

        const key = await crypto.subtle.importKey("jwk", jwk, ALGORITHM, false, ["verify"]);
        const signed = new TextEncoder().encode(`${head}.${body}`);

        if (!(await crypto.subtle.verify(ALGORITHM, key, bytesOf(signature), signed))) {
            return undefined;
        }

        const pass = read<{ iss: string; aud: string[]; exp: number; nbf?: number; email?: string }>(body);
        const now = Date.now() / 1000;

        const isValid =
            pass.iss === gate.team &&
            [pass.aud].flat().includes(gate.audience) &&
            pass.exp > now &&
            (pass.nbf ?? 0) <= now;

        return isValid ? pass.email?.toLowerCase() : undefined;
    } catch (error) {
        console.error(error);

        return undefined;
    }
}
