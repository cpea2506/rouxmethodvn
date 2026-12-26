// Runs Studio on the web, where even its page is only for people who may edit.
import { StudioError } from "../lessons.ts";
import { personOf } from "./access.ts";
import { answer } from "./api.ts";
import { backUp, type Store } from "./backup.ts";
import type { Database } from "./drafts.ts";

interface Env {
    DB: Database;
    /** The page of Studio with its scripts. */
    ASSETS: { fetch(request: Request): Promise<Response> };
    SITE: string;
    TEAM: string;
    AUDIENCE: string;
    /** What the page may load, worked out while Studio is built. */
    POLICY: string;
    /** Secret address that starts a new build of the public site. */
    DEPLOY_HOOK?: string;
    BACKUPS: Store;
    ACCOUNT: string;
    DATABASE: string;
    /** Secret token that may only export the database. */
    BACKUP_TOKEN?: string;
}

async function rebuild({ DEPLOY_HOOK }: Env): Promise<void> {
    if (!DEPLOY_HOOK) {
        throw new StudioError("build", "DEPLOY_HOOK");
    }

    const response = await fetch(DEPLOY_HOOK, { method: "POST" });

    if (!response.ok) {
        throw new StudioError("build", `Cloudflare ${response.status}`);
    }
}

async function respond(request: Request, env: Env): Promise<Response> {
    const email = await personOf(request, { team: env.TEAM, audience: env.AUDIENCE });

    if (!email) {
        return new Response("Forbidden", { status: 403 });
    }

    const { pathname } = new URL(request.url);

    if (pathname === "/") {
        return new Response(null, { status: 302, headers: { Location: "/studio/" } });
    }

    if (/^\/(api|media)\//.test(pathname)) {
        return answer(request, { db: env.DB, email, site: env.SITE, rebuild: () => rebuild(env) });
    }

    return env.ASSETS.fetch(request);
}

export default {
    async fetch(request: Request, env: Env): Promise<Response> {
        const { body, status, headers } = await respond(request, env);
        const guarded = new Headers(headers);

        guarded.set("Content-Security-Policy", env.POLICY);
        guarded.set("Referrer-Policy", "strict-origin-when-cross-origin");
        guarded.set("X-Content-Type-Options", "nosniff");
        guarded.set("X-Frame-Options", "DENY");
        guarded.set("X-Robots-Tag", "noindex, nofollow");

        return new Response(body, { status, headers: guarded });
    },

    /** Runs once a week. A failure shows in the list of runs on Cloudflare. */
    async scheduled({ scheduledTime }: { scheduledTime: number }, env: Env): Promise<void> {
        if (!env.BACKUP_TOKEN) {
            throw new Error("BACKUP_TOKEN is not set");
        }

        const source = { account: env.ACCOUNT, database: env.DATABASE, token: env.BACKUP_TOKEN };

        await backUp(source, env.BACKUPS, new Date(scheduledTime).toISOString().slice(0, 10));
    },
};
