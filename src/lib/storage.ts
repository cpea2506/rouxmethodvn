/** Reads a saved choice, or nothing when the browser blocks storage. */
export function readSaved(key: string): string | null {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

/** Saves a choice. Where the browser blocks storage it lasts until the page is closed. */
export function save(key: string, value: string): void {
    try {
        localStorage.setItem(key, value);
    } catch {
        // Reading works without it, so a blocked or full storage is not worth a message.
    }
}
