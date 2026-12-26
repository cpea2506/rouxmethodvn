import { readMarks, toggledMark } from "./reader-marks.ts";
import { readSaved, save } from "./storage.ts";

/** Cubes that the reader has marked, by their ids. */
class ReaderMarks {
    readonly #key: string;
    // Replaced as a whole, which is what makes Svelte draw its readers again.
    #ids = $state.raw<ReadonlySet<string>>(new Set());

    constructor(key: string) {
        this.#key = key;
        this.#ids = readMarks(readSaved(key));

        // Another open tab shares the same marks.
        window.addEventListener("storage", ({ key: changed, newValue }) => {
            if (changed === key) {
                this.#ids = readMarks(newValue);
            }
        });
    }

    has = (id: string): boolean => this.#ids.has(id);

    count = (ids: readonly string[]): number => ids.filter(this.has).length;

    toggle(id: string): void {
        const saved = readSaved(this.#key);
        // Another tab may have saved since, while a blocked storage only leaves the marks shown here.
        const next = toggledMark(saved === null ? this.#ids : readMarks(saved), id);

        this.#ids = readMarks(next);
        save(this.#key, next);
    }
}

export const learned = new ReaderMarks("learned-figures");
export const favourites = new ReaderMarks("favourite-figures");
