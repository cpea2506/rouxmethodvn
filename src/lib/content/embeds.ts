const PLAYER = /^https:\/\/(www\.youtube(-nocookie)?\.com|drive\.google\.com|player\.vimeo\.com)\/[^\s"<>]+$/;

/** What a website may do in a lesson. Leading the reader away from it is not part of that. */
const SANDBOX = "allow-scripts allow-same-origin allow-forms allow-popups";

export const isPlayer = (src: string): boolean => PLAYER.test(src);

/** Returns the address of a video player that does not follow the reader, where there is one. */
function privatePlayer(src: string): string {
    const url = new URL(src);

    if (url.hostname === "www.youtube.com") {
        url.hostname = "www.youtube-nocookie.com";
    }

    if (url.hostname === "player.vimeo.com") {
        url.searchParams.set("dnt", "1");
    }

    return url.href;
}

/** Returns the attributes of the frame that shows a video or a website, whose limits have to come first. */
export function frameOf(src: string) {
    if (isPlayer(src)) {
        return { class: "embed", src: privatePlayer(src) };
    }

    // An address of another kind can hold a script, which would run as part of this site.
    if (!src.startsWith("https://")) {
        throw new Error(`Not a website: ${src.slice(0, 40)}`);
    }

    return { class: "embed website", sandbox: SANDBOX, title: new URL(src).hostname, src };
}
