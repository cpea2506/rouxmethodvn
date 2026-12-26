import type { Localized } from "../types.ts";
import type { CubeFields } from "./types.ts";

type Text = Localized<string>;

interface Entry {
    title: Text;
    text: Text;
}

interface LabelledLink {
    label: Text;
    /** A page of this site as `/path#anchor`, or the address of another one. */
    href: string;
}

export interface Solve {
    scramble: string;
    /** Turns of the whole cube before the first move. */
    inspection: string;
    stages: { name: string; alg: string }[];
    caption: Text;
}

export interface MethodStep {
    name: string;
    short: string;
    href: string;
    cube: CubeFields;
    text: Text;
}

export interface HomeContent {
    kicker: Text;
    title: Text;
    lead: Text;
    buttons: LabelledLink[];
    solve: Solve;
    steps: { title: Text; lead: Text; items: MethodStep[] };
    paths: { title: Text; items: (Entry & { href: string })[] };
    more: { title: Text; items: LabelledLink[] };
}

export interface ContactContent {
    kicker: Text;
    title: Text;
    lead: Text;
    people: { name: string; initials: string; role: Text; color: string }[];
    thanks: Entry;
}

export interface PracticeSet {
    /** Lesson whose cubes are asked about. */
    source: string;
    /** Answers to choose from, each the name of a cube or a word in the heading above it. */
    groups: string[];
}

export interface PracticeContent {
    title: Text;
    lead: Text;
    /** Lessons to choose from, where one alone needs no choice. */
    sets: PracticeSet[];
    /** What the home page counts, such as cases to practise. */
    count: Text;
}

export interface SiteContent {
    name: string;
    /** What search engines and link previews tell about the site. */
    description: string;
    footer: Text;
    note: Text;
    archive: LabelledLink;
    /** Address of the code, where readers report mistakes. */
    repository: string;
}

/** What the site shows beside its lessons, by the page it belongs to. */
export interface Settings {
    home: HomeContent;
    contact: ContactContent;
    practice: PracticeContent;
    site: SiteContent;
}

export type SettingName = keyof Settings;

export const SETTING_NAMES = ["home", "contact", "practice", "site"] as const satisfies readonly SettingName[];

export const isSettingName = (name: string): name is SettingName => SETTING_NAMES.some((each) => each === name);
