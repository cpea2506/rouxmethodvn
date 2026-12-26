import type { PageLink } from "./lessons.ts";

/** How often to look whether a published lesson has reached the site. */
const CHECK_MS = 10_000;
/** Longest wait for a lesson to reach the site, well over what building it takes. */
const LIMIT_MS = 15 * 60_000;

/** The saved copy of each lesson that the public site shows now. */
export class Release {
    private versions = $state.raw<Record<string, number>>();

    get isKnown(): boolean {
        return Boolean(this.versions);
    }

    /** Tells whether readers see the lesson, or a newer copy that somebody else has published. */
    has({ path, published }: PageLink): boolean {
        return Boolean(published) && (this.versions?.[path] ?? 0) >= Number(published);
    }

    /** Asks the site again and again, since building it takes a few minutes on the web. */
    watch(site: string, onlate: () => void): () => void {
        const start = Date.now();

        void this.check(site);

        const timer = setInterval(() => {
            if (Date.now() - start < LIMIT_MS) {
                return void this.check(site);
            }

            clearInterval(timer);
            onlate();
        }, CHECK_MS);

        return () => clearInterval(timer);
    }

    private async check(site: string): Promise<void> {
        try {
            const response = await fetch(`${site}release.json`, { cache: "no-store" });

            this.versions = await response.json();
        } catch {
            // The site is only asked again, since nothing in Studio depends on the answer.
        }
    }
}
