/** Decodes a path, returning "" so a hand-typed stray `%` lands on the home page, not a throw. */
export function decode(text: string): string {
    try {
        return decodeURIComponent(text);
    } catch {
        return "";
    }
}

export interface Target {
    path: string;
    anchor: string;
}

/** Returns the page that `/path#anchor` leads to, or nothing for another website. */
export function targetOf(link: string): Target | undefined {
    if (!/^\/(?!\/)/.test(link)) {
        return undefined;
    }

    const [path = "", anchor = ""] = link.slice(1).split("#");

    return { path: decode(path).replace(/\/$/, ""), anchor: decode(anchor) };
}
