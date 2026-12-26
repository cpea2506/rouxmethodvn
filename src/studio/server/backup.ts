// Copies the whole database to private storage, since its own history only reaches back some days.

export interface Store {
    put: (name: string, content: ReadableStream | null) => Promise<unknown>;
}

interface Source {
    account: string;
    database: string;
    /** Token that may only export databases. */
    token: string;
}

interface Export {
    at_bookmark?: string;
    error?: string;
    result?: { signed_url?: string };
}

const WAIT_MS = 2000;
/** How often to ask whether the copy is ready, which takes seconds for a database of this size. */
const MAX_ASKS = 60;

async function ask({ account, database, token }: Source, body: object): Promise<Export> {
    const response = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${account}/d1/database/${database}/export`,
        {
            method: "POST",
            headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
            body: JSON.stringify(body),
        },
    );

    const { result } = (await response.json()) as { result?: Export };

    if (!response.ok || !result || result.error) {
        throw new Error(`No backup: Cloudflare ${response.status} ${result?.error ?? ""}`.trim());
    }

    return result;
}

/** Saves the database as one file of SQL, named by its day, and returns the name. */
export async function backUp(source: Source, store: Store, day: string, wait = WAIT_MS): Promise<string> {
    let state = await ask(source, { output_format: "polling" });

    for (let asks = 0; !state.result?.signed_url; asks += 1) {
        if (asks === MAX_ASKS) {
            throw new Error("No backup: the export takes too long");
        }

        await new Promise((resolve) => setTimeout(resolve, wait));
        state = await ask(source, { output_format: "polling", current_bookmark: state.at_bookmark });
    }

    const file = await fetch(state.result.signed_url);

    if (!file.ok) {
        throw new Error(`No backup: the file answers ${file.status}`);
    }

    const name = `${day}.sql`;

    await store.put(name, file.body);

    return name;
}
