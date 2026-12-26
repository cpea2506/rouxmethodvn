/** Share of the window above which a heading has been reached. */
const READING_LINE = 0.35;

/** Reports the heading being read, and again each time it changes, until the returned function runs. */
export function watchParts(ids: string[], onread: (id: string) => void): () => void {
    const elements = ids.flatMap((id) => document.getElementById(id) ?? []);

    // Everything above the line counts as seen, so a heading reports each time it crosses the line.
    const observer = new IntersectionObserver(
        () => {
            const line = innerHeight * READING_LINE + 1;

            onread(elements.findLast((each) => each.getBoundingClientRect().top <= line)?.id ?? "");
        },
        { rootMargin: `999999px 0px -${(1 - READING_LINE) * 100}% 0px` },
    );

    for (const element of elements) {
        observer.observe(element);
    }

    return () => observer.disconnect();
}
