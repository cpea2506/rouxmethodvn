import type { Hue } from "./palette.ts";
import type { Settings } from "./settings.ts";

/** What a review says about a part of a page, which has none of these anywhere else. */
export type Mark = "added" | "removed";

export interface Run {
    text: string;
    bold?: boolean;
    italic?: boolean;
    /** Name of a hue, or a colour of the writer's own. */
    color?: string;
    href?: string;
    mark?: Mark;
}

export interface FigureAlg {
    /** What the card shows, which may hold a remark beside the moves. */
    text: string;
    /** Moves as the cube plays them. */
    alg: string;
    recommended: boolean;
    tags: string[];
}

/** What is kept of a cube, which `cubeSpec` reads. */
export type CubeFields = Record<string, string>;

export interface CubeSnapshot {
    yaw: number;
    pitch: number;
    /** A face letter or "." for a grey sticker per slot, 54 on a 3x3 and 96 on a 4x4. */
    facelets: string;
    /** Sticker positions (indices of `facelets`) to fade, for what the lesson is not about. */
    faded?: number[];
    arrows?: Arrow[];
}

/** Points from one sticker to another, by their places at the start. */
export interface Arrow {
    from: number;
    to: number;
    hue: Hue;
}

/** The ways a cube is drawn. "back" adds the hidden faces in a smaller cube. */
export type ViewMode = "cube" | "back" | "see-through";

export interface FigureData {
    id: string;
    title: Run[];
    algs: FigureAlg[];
    cube: CubeSnapshot;
    /** Moves that build the case from a solved cube, when the page gives them. */
    scramble?: string;
    /** Set when the algorithms are parts of one solution, played one after another. */
    steps?: true;
    /** Set when the page shows the start as a still picture, drawn this way. */
    still?: ViewMode;
    /** Starts a new grid although a cube stands right before it. */
    newGrid?: true;
    mark?: Mark;
}

export type FigureBlock = { type: "figure" } & FigureData;

export const IMAGE_SIZES = ["small", "medium"] as const;
/** Width of a picture that should not fill the column. */
export type ImageSize = (typeof IMAGE_SIZES)[number];

/** How a paragraph is drawn when it is not plain text. */
export const LOOKS = ["label", "result", "moves", "note"] as const;
export type Look = (typeof LOOKS)[number];

export interface SubList {
    ordered: boolean;
    items: Run[][];
}

export interface List extends SubList {
    /** Number of the first item when it is not 1, such as a list that goes on after a picture. */
    start?: number;
    /** Lists inside this one, by the position of the item that holds them. */
    children?: Record<number, SubList>;
}

export type DisplayBlock =
    | { type: "heading"; level: 2 | 3 | 4; id: string; runs: Run[] }
    | { type: "paragraph"; runs: Run[]; look?: Look; color?: string }
    | ({ type: "list" } & List)
    | { type: "image"; file: string; alt?: string; size?: ImageSize; mark?: Mark }
    | { type: "embed"; src: string; openUrl?: string; mark?: Mark }
    | FigureBlock
    /** Cubes that share a grid, also when there is only one. */
    | { type: "gallery"; id: string; figures: FigureData[] };

export interface Page {
    path: string;
    /** Short name used in navigation. */
    title: string;
    /** Large heading from the original page banner, empty if it had none. */
    banner: string;
    /** Colour of the section, on a main item of the menu that does not have the usual one. */
    color?: string;
    blocks: DisplayBlock[];
}

export interface NavNode {
    path: string;
    title: string;
    children: NavNode[];
}

export interface SearchEntry {
    id: string;
    kind: "page" | "section" | "alg";
    title: string;
    context: string;
    path: string;
    anchor: string;
    haystack: string;
}

/** What every page needs at once, so the pages themselves can load when they are opened. */
export interface SiteIndex {
    nav: NavNode[];
    order: string[];
    titles: Record<string, string>;
    englishTitles: Record<string, string>;
    /** Colours chosen for sections, by the path of their main item. */
    colors: Record<string, string>;
    settings: Settings;
    stats: { cubes: number; cases: number };
    /** Ids of the cubes with an algorithm, which the progress count of a menu entry reads. */
    learnable: Record<string, string[]>;
}

export interface Site {
    pages: Record<string, Page>;
    nav: NavNode[];
    order: string[];
    search: SearchEntry[];
}
