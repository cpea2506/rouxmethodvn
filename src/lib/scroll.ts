const STORAGE_KEY = "scroll";

/** How far each history entry was scrolled, by the key stored in its state. */
let positions = new Map<string, number>();
let entry = "";
let arrived: number | undefined;

/** Names the current history entry and looks up where the reader left it. */
export function arrive(): void {
    entry = (history.state as { key?: string } | null)?.key ?? "";

    if (!entry) {
        entry = Math.random().toString(36).slice(2);
        history.replaceState({ key: entry }, "");
    }

    arrived = positions.get(entry);
}

function restore(): void {
    try {
        positions = new Map(JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "[]") as [string, number][]);
    } catch {
        positions = new Map();
    }
}

function store(): void {
    try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...positions]));
    } catch {
        // Without storage only a reload forgets the place.
    }
}

/**
 * Remembers the place in every page the reader has opened. The browser cannot do it, because a
 * lesson has no height yet when the browser would scroll.
 */
export function startScrollMemory(): void {
    const remember = () => positions.set(entry, scrollY);

    history.scrollRestoration = "manual";
    restore();
    arrive();
    addEventListener("scroll", remember, { passive: true });
    addEventListener("pagehide", store);
}

/** Scrolls to an element and moves the focus there, telling whether the page has it. */
export function scrollToAnchor(anchor: string): boolean {
    const target = anchor ? document.getElementById(anchor) : null;

    if (!target) {
        return false;
    }

    target.scrollIntoView();

    if (!target.hasAttribute("tabindex")) {
        target.tabIndex = -1;
    }

    target.focus({ preventScroll: true });

    return true;
}

/** Longest time a page takes to reach its height, after its cubes and letters are drawn. */
const SETTLING = 1000;
const MOVES = ["wheel", "touchstart", "pointerdown", "keydown", "popstate"];

/** Keeps a place in view while the page settles, unless the reader moves first. */
function hold(place: number): void {
    const go = () => scrollTo(0, place);
    const observer = new ResizeObserver(go);

    const stop = () => {
        observer.disconnect();

        for (const move of MOVES) {
            removeEventListener(move, stop);
        }
    };

    go();
    observer.observe(document.body);

    for (const move of MOVES) {
        addEventListener(move, stop, { passive: true });
    }

    setTimeout(stop, SETTLING);
}

/** Tells whether the reader comes back to a place further down. */
export const hasPlace = (): boolean => Boolean(arrived);

/** Scrolls to where the reader left this history entry, telling whether there was such a place. */
export function scrollBack(): boolean {
    if (arrived === undefined) {
        return false;
    }

    hold(arrived);

    return true;
}
