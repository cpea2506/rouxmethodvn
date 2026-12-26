/** Reads the saved marks, where an old or broken value counts as none. */
export function readMarks(saved: string | null): Set<string> {
    try {
        const stored: unknown = JSON.parse(saved ?? "[]");

        return new Set(Array.isArray(stored) ? stored.filter((each): each is string => typeof each === "string") : []);
    } catch {
        return new Set();
    }
}

/** Marks a case, or takes its mark away, and returns what to save. */
export const toggledMark = (marks: ReadonlySet<string>, id: string): string =>
    JSON.stringify(marks.has(id) ? [...marks].filter((each) => each !== id) : [...marks, id]);
