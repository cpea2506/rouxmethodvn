// Keeps what a reader has opened, so algorithms still work at a competition with bad reception.

interface Waiting extends Event {
    waitUntil: (work: Promise<unknown>) => void;
}

interface Fetching extends Waiting {
    request: Request;
    respondWith: (response: Promise<Response>) => void;
}

interface Worker {
    clients: { claim: () => Promise<void> };
    addEventListener: ((name: "install" | "activate", listener: (event: Waiting) => void) => void) &
        ((name: "fetch", listener: (event: Fetching) => void) => void);
}

/** Changes with every build, whose files belong together. */
declare const BUILD: string;

/** A page without text, which the scripts fill for any address. */
const SHELL = "offline/";

const worker = globalThis as unknown as Worker;
const keep = async () => caches.open(BUILD);

async function dropOldBuilds(): Promise<void> {
    const names = await caches.keys();

    await Promise.all(names.filter((name) => name !== BUILD).map(async (name) => caches.delete(name)));
}

/** Answers from the internet and keeps a copy, which is only shown when there is none. */
async function openPage(request: Request): Promise<Response> {
    const kept = await keep();

    try {
        const response = await fetch(request);

        if (response.ok) {
            await kept.put(request.url, response.clone());
        }

        return response;
    } catch (error) {
        const copy = (await kept.match(request.url)) ?? (await kept.match(SHELL));

        if (!copy) {
            throw error;
        }

        return copy;
    }
}

/** Answers with the copy first, because a file changes its name with its content. */
async function openFile(request: Request): Promise<Response> {
    const kept = await keep();
    const copy = await kept.match(request.url);

    if (copy) {
        return copy;
    }

    const response = await fetch(request);

    if (response.ok) {
        await kept.put(request.url, response.clone());
    }

    return response;
}

worker.addEventListener("install", (event) => {
    event.waitUntil(keep().then(async (kept) => kept.add(SHELL)));
});

worker.addEventListener("activate", (event) => {
    event.waitUntil(dropOldBuilds().then(async () => worker.clients.claim()));
});

worker.addEventListener("fetch", (event) => {
    const { request } = event;

    if (request.method !== "GET" || new URL(request.url).origin !== location.origin) {
        return;
    }

    event.respondWith(request.mode === "navigate" ? openPage(request) : openFile(request));
});

// Without this its types would mix with those of the browser.
export {};
