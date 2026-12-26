/** Returns where to report a mistake, with the page and the cube already named by their address. */
export function reportAt(repository: string, place: string): string {
    const page = place && new URL(place, document.baseURI).href;

    return `${repository}/issues/new?${new URLSearchParams({ template: "lesson.yml", page })}`;
}
