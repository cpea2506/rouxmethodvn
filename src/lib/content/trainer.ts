import { plain } from "./runs.ts";
import type { PracticeSet } from "./settings.ts";
import type { FigureBlock, Page } from "./types.ts";

export interface TrainerCase {
    figure: FigureBlock;
    group: string;
}

/** Lists the cubes of a page with the words of the heading above each. */
function casesIn(page: Page): { figure: FigureBlock; words: string[] }[] {
    let words: string[] = [];

    return page.blocks.flatMap((block) => {
        if (block.type === "heading") {
            words = plain(block.runs).trim().split(/\s+/);
        }

        return block.type === "figure" ? [{ figure: block, words }] : [];
    });
}

const nameOf = ({ title }: FigureBlock): string => plain(title).trim();

/** Lists the cubes of a lesson that have one of the answers, by their heading or their own name. */
export const trainerCasesOf = (page: Page, groups: PracticeSet["groups"]): TrainerCase[] =>
    casesIn(page).flatMap(({ figure, words }) => {
        const group = [...words, nameOf(figure)].find((name) => groups.includes(name));

        return group ? [{ figure, group }] : [];
    });

export interface Answers {
    /** What tells the headings with cubes apart, such as "As" for "CMLL As - AntiSune". */
    headings: string[];
    /** The names of the cubes. */
    names: string[];
}

/** Lists what a lesson can ask for, where a single answer would be no question. */
export function answersIn(page: Page): Answers {
    const cases = casesIn(page);
    const headings = [...new Set(cases.map(({ words }) => words))].filter((words) => words.length);
    const isShared = (word: string) => headings.every((heading) => heading.includes(word));
    // Headings that share no word, such as two sentences, name no group of cases.
    const areGroups = headings.every((heading) => heading.length === 1 || heading.some(isShared));
    const apart = headings.map((heading) => heading.find((word) => !isShared(word)) ?? heading.at(-1) ?? "");
    const distinct = (names: string[]) => [...new Set(names.filter(Boolean))];
    const choice = (names: string[]) => (names.length > 1 ? names : []);

    return {
        headings: areGroups ? choice(distinct(apart)) : [],
        names: choice(distinct(cases.map(({ figure }) => nameOf(figure)))),
    };
}
