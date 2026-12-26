// Finds out whether a website lets a lesson show it, which only a server can read.
import { StudioError } from "../lessons.ts";
import { isEmbed } from "../safe.ts";

/** Longest wait for a website, in milliseconds. */
const PATIENCE = 8000;
const MAX_REDIRECTS = 5;

/** Returns an address that is safe to ask for and to show, or throws. */
function safeAddress(address: string, own: string[]): URL {
    const url = isEmbed(address) ? new URL(address) : undefined;

    // A page of this site could reach out of its frame, because it shares the address of the lesson.
    if (!url || own.includes(url.host)) {
        throw new StudioError("embedAddress");
    }

    return url;
}

function fits(source: string, site: URL): boolean {
    if (source === "*" || source === site.protocol) {
        return true;
    }

    const host = source.replace(/^https?:\/\//, "").replace(/[:/].*$/, "");

    return host.startsWith("*.") ? site.hostname.endsWith(host.slice(1)) : host === site.hostname;
}

/** Reads the two headers a website uses to say who may show it, of which the newer one counts first. */
export function letsShow(headers: Headers, site: URL): boolean {
    const policies = (headers.get("content-security-policy") ?? "")
        .toLowerCase()
        .split(",")
        .flatMap((policy) => {
            const rule = /(?:^|;)\s*frame-ancestors(?=[\s;]|$)([^;]*)/.exec(policy);

            // A rule that names nobody lets nobody in.
            return rule ? [rule[1] ?? ""] : [];
        });

    if (policies.length) {
        return policies.every((policy) =>
            policy
                .trim()
                .split(/\s+/)
                .some((source) => fits(source, site)),
        );
    }

    return !/deny|sameorigin/i.test(headers.get("x-frame-options") ?? "");
}

/** Follows a website to where it ends up, checking each address before it is asked. */
async function answerOf(first: URL, own: string[]): Promise<{ url: URL; response: Response }> {
    const signal = AbortSignal.timeout(PATIENCE);
    let url = first;

    for (let i = 0; i <= MAX_REDIRECTS; i += 1) {
        const response = await fetch(url, { headers: { accept: "text/html" }, redirect: "manual", signal });
        const next = response.headers.get("location");

        await response.body?.cancel();

        if (response.status < 300 || response.status >= 400 || !next) {
            return { url, response };
        }

        url = safeAddress(new URL(next, url).href, own);
    }

    throw new StudioError("embedSilent");
}

/** Opens a website as a reader would, and returns where it ended up. */
export async function findWebsite(address: string, site: URL, own: string[]): Promise<string> {
    const first = safeAddress(address, own);

    const { url, response } = await answerOf(first, own).catch((error: unknown) => {
        throw error instanceof StudioError ? error : new StudioError("embedSilent");
    });

    // Other errors may be meant for servers only, while a reader still gets the page.
    if (response.status === 404 || response.status === 410 || response.status >= 500) {
        throw new StudioError("embedSilent");
    }

    if (!letsShow(response.headers, site)) {
        throw new StudioError("embedClosed");
    }

    url.hash ||= first.hash;

    return url.href;
}
