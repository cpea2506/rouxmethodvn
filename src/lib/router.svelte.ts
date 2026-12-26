import { decode, targetOf } from "./links.ts";
import { arrive, scrollToAnchor } from "./scroll.ts";

export interface Route {
    /** Page path without slashes around it, empty for the home page. */
    path: string;
    /** Element id to scroll to after navigating. */
    anchor: string;
}

/** Returns the address all pages are under, which for Studio is not the root of its site. */
const root = (): string => new URL(document.baseURI).pathname;

/** Returns the address of a page, relative to the root of the site. */
export function href(path: string, anchor = ""): string {
    return `${path ? `${encodeURI(path)}/` : "./"}${anchor ? `#${anchor}` : ""}`;
}

/** Returns the attributes of a link, which opens another website in a tab of its own. */
export function linkTo(link: string): { href: string; target?: string; rel?: string } {
    const target = targetOf(link);

    return target
        ? { href: href(target.path, target.anchor) }
        : { href: link, target: "_blank", rel: "noopener noreferrer" };
}

const read = ({ pathname, hash }: { pathname: string; hash: string }): Route => ({
    path: decode(pathname.slice(root().length)).replace(/\/$/, ""),
    anchor: decode(hash.slice(1)),
});

export const route = $state<Route>(read(location));

/** Address the reader was at before opening the contact page, for a report that names it. */
export const trail = $state({ from: "" });

function sync(): void {
    arrive();
    const next = read(location);

    if (next.path === "contact" && route.path !== "contact") {
        trail.from = route.path && href(route.path, route.anchor);
    }

    // Only the page a reader lands on is there before the scripts, so later ones may fade in.
    if (next.path !== route.path) {
        delete document.documentElement.dataset.first;
    }

    route.path = next.path;
    route.anchor = next.anchor;
}

/** Opens a page, or scrolls again to a place whose address is already open. */
export function navigate(path: string, anchor = ""): void {
    if (path !== route.path || anchor !== route.anchor) {
        history.pushState(null, "", href(path, anchor));
        sync();
    } else if (!scrollToAnchor(anchor)) {
        scrollTo(0, 0);
    }
}

/** Opens links to pages of the site without loading everything again. */
function onClick(event: MouseEvent): void {
    const { target, button, ctrlKey, metaKey, shiftKey, altKey } = event;
    const link = target instanceof Element ? target.closest<HTMLAnchorElement>("a[href]") : null;
    const isPlain = !button && !ctrlKey && !metaKey && !shiftKey && !altKey;

    if (!link || !isPlain || event.defaultPrevented || link.target || link.isContentEditable) {
        return;
    }

    if (link.origin !== location.origin || !link.pathname.startsWith(root())) {
        return;
    }

    event.preventDefault();
    const { path, anchor } = read(link);

    navigate(path, anchor);
}

export function startRouter(): () => void {
    addEventListener("popstate", sync);
    addEventListener("click", onClick);

    return () => {
        removeEventListener("popstate", sync);
        removeEventListener("click", onClick);
    };
}
