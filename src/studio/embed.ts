/** Returns an address with encryption, since a page that has it cannot show one without. */
export const secured = (link: string): string => link.trim().replace(/^http:/i, "https:");

/** Returns where the player of a video is, for a link people copy from the address bar. */
export function playerOf(link: string): string | undefined {
    let url: URL;

    try {
        url = new URL(link.trim());
    } catch {
        return undefined;
    }

    const host = url.hostname.replace(/^(www|m)\./, "");
    const parts = url.pathname.split("/").filter(Boolean);

    if (host === "youtu.be" || host === "youtube.com" || host === "youtube-nocookie.com") {
        const isNamed = ["embed", "shorts", "live"].includes(parts[0] ?? "");
        const id = host === "youtu.be" ? parts[0] : isNamed ? parts[1] : url.searchParams.get("v");
        const start = secondsOf(url.searchParams.get("t") ?? url.searchParams.get("start") ?? "");

        if (!id || !/^[\w-]{6,}$/.test(id)) {
            return undefined;
        }

        return `https://www.youtube.com/embed/${id}${start ? `?start=${start}` : ""}`;
    }

    if (host === "drive.google.com") {
        const id = parts[0] === "file" ? parts[2] : url.searchParams.get("id");

        return id ? `https://drive.google.com/file/d/${id}/preview` : undefined;
    }

    if (host === "vimeo.com" || host === "player.vimeo.com") {
        const id = parts.find((part) => /^\d+$/.test(part));

        return id ? `https://player.vimeo.com/video/${id}` : undefined;
    }

    return undefined;
}

/** Reads `90`, `90s` and `1m30s`, the ways YouTube writes a start time. */
function secondsOf(time: string): number {
    const [, hours = 0, minutes = 0, seconds = 0] = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(time) ?? [];

    return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
}
