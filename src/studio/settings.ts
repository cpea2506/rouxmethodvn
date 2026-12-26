// Lists what the pages beside the lessons hold, which both their form and their checks follow.
import type { SettingName, Settings } from "../lib/content/settings.ts";
import { LOCALES, type Locale, type Localized } from "../lib/types.ts";
import { buildFigure, cubeSpec, isCubeFields } from "../lib/content/case.ts";
import { isMove } from "../lib/cube/notation.ts";
import { targetOf } from "../lib/links.ts";
import type { StudioKey } from "./messages.ts";
import { isColor, isFields, isLink, isWebAddress } from "./safe.ts";

/** Pages of the site beside the lessons that a link can lead to. */
export const PAGES = ["practice", "favourites", "contact"] as const;

interface Common {
    label: StudioKey;
    isRequired?: boolean;
    /** Set for words short enough to stand beside other fields. */
    isShort?: boolean;
}

export type Field = Common &
    (
        | {
              /** `words` are written in both languages, and every other kind is the same in both. */
              type: "words" | "text" | "link" | "website" | "lesson" | "moves" | "color" | "cube";
          }
        /** Names from the headings of the lesson that the field `of` holds. */
        | { type: "answers"; of: string }
        | { type: "group" | "list"; fields: Fields }
    );

export type Fields = Record<string, Field>;

/** Makes sure that no part of a page is left out of its form. */
type FieldsOf<T> = { [Key in keyof T]: Field };

const words = (label: StudioKey, isRequired = false): Field => ({ type: "words", label, isRequired });
const text = (label: StudioKey, isRequired = false): Field => ({ type: "text", label, isRequired });
const link: Field = { type: "link", label: "link", isRequired: true };
const list = (label: StudioKey, fields: Fields): Field => ({ type: "list", label, fields });
const group = (label: StudioKey, fields: Fields): Field => ({ type: "group", label, fields });

const links = { label: { ...words("linkText", true), isShort: true }, href: link };

export const SETTINGS: { [Name in SettingName]: FieldsOf<Settings[Name]> } = {
    home: {
        kicker: words("kicker"),
        title: words("title", true),
        lead: words("lead"),
        buttons: list("buttons", links),
        solve: group("solve", {
            scramble: { type: "moves", label: "scramble" },
            inspection: { type: "moves", label: "inspection" },
            stages: list("stages", {
                name: text("cubeTitle", true),
                alg: { type: "moves", label: "algorithm", isRequired: true },
            }),
            caption: words("caption"),
        }),
        steps: group("steps", {
            title: words("title", true),
            lead: words("lead"),
            items: list("entries", {
                name: text("cubeTitle", true),
                short: text("short", true),
                href: link,
                text: words("about"),
                cube: { type: "cube", label: "cube" },
            }),
        }),
        paths: group("paths", {
            title: words("title", true),
            items: list("entries", { title: words("title", true), text: words("about"), href: link }),
        }),
        more: group("more", { title: words("title", true), items: list("entries", links) }),
    },
    contact: {
        kicker: words("kicker"),
        title: words("title", true),
        lead: words("lead"),
        people: list("team", {
            name: text("cubeTitle", true),
            initials: text("initials", true),
            role: words("role"),
            color: { type: "color", label: "color" },
        }),
        thanks: group("thanks", { title: words("title", true), text: words("about") }),
    },
    practice: {
        title: words("title", true),
        lead: words("lead"),
        sets: list("entries", {
            source: { type: "lesson", label: "source", isRequired: true },
            groups: { type: "answers", of: "source", label: "groups", isRequired: true },
        }),
        count: words("count", true),
    },
    site: {
        name: text("siteName", true),
        description: text("description", true),
        footer: words("footer"),
        note: words("footerNote"),
        archive: group("archive", links),
        repository: { type: "website", label: "repository", isRequired: true },
    },
};

const textIn = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
const partsOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** Returns a value with every part the field asks for and no other. */
function tidied(field: Field, value: unknown): unknown {
    switch (field.type) {
        case "words": {
            const { vi, en } = isFields(value) ? value : {};

            return { vi: textIn(vi), en: textIn(en) };
        }
        case "answers":
            return partsOf(value).map(textIn).filter(Boolean);
        case "cube":
            return isCubeFields(value) ? value : {};
        case "group":
            return tidiedAll(field.fields, value);
        case "list":
            return partsOf(value).map((each) => tidiedAll(field.fields, each));
        default:
            return textIn(value);
    }
}

export const tidiedAll = (fields: Fields, value: unknown): Record<string, unknown> =>
    Object.fromEntries(
        Object.entries(fields).map(([key, field]) => [key, tidied(field, isFields(value) ? value[key] : undefined)]),
    );

function isDrawable(value: unknown): boolean {
    try {
        return isCubeFields(value) && Boolean(buildFigure("", cubeSpec(value)));
    } catch {
        return false;
    }
}

/** Tells whether a single value cannot be shown on the site. */
export function isWrong({ type, isRequired }: Field, value: unknown): boolean {
    const written = type === "words" && isFields(value) ? textIn(value.vi) : textIn(value);

    if (type === "answers") {
        return Boolean(isRequired) && !partsOf(value).length;
    }

    if (type === "cube") {
        return !isDrawable(value);
    }

    if (!written) {
        return Boolean(isRequired);
    }

    switch (type) {
        case "link":
            return !isLink(written);
        case "website":
            return !isWebAddress(written);
        case "color":
            return !isColor(written);
        case "moves":
            return !written.split(/\s+/).every((move) => isMove(move));
        default:
            return false;
    }
}

interface Leaf {
    field: Field;
    value: unknown;
    /** Where it is in the page, such as `steps.items.0.alg`. */
    place: string;
}

/** Lists the single values of a page in the order of its form. */
export const leavesOf = (fields: Fields, value: unknown, place = ""): Leaf[] =>
    Object.entries(fields).flatMap(([key, field]): Leaf[] => {
        const own = isFields(value) ? value[key] : undefined;
        const at = place + key;

        switch (field.type) {
            case "group":
                return leavesOf(field.fields, own, `${at}.`);
            case "list":
                return partsOf(own).flatMap((each, i) => leavesOf(field.fields, each, `${at}.${i}.`));
            default:
                return [{ field, value: own, place: at }];
        }
    });

/** Returns the pages of this site that a page leads to. */
export const pagesIn = (path: SettingName, content: unknown): string[] =>
    leavesOf(SETTINGS[path], content).flatMap(({ field, value }) => {
        const page = field.type === "link" ? targetOf(textIn(value))?.path : field.type === "lesson" && textIn(value);

        return page ? [page] : [];
    });

interface Said {
    locale?: Locale;
    text: string;
}

/** Returns every text of a page by its place, once for each language it is written in. */
const textsOf = (path: SettingName, content: unknown): Map<string, Said> =>
    new Map(
        leavesOf(SETTINGS[path], content).flatMap(({ field, value, place }): [string, Said][] => {
            if (field.type === "words") {
                return LOCALES.map((locale) => [
                    `${place} ${locale}`,
                    { locale, text: textIn((value as Localized<string>)[locale]) },
                ]);
            }

            const shown = field.type === "cube" && isFields(value) ? value.alg : value;

            return [[place, { text: Array.isArray(shown) ? shown.join(", ") : textIn(shown) }]];
        }),
    );

/** Lists the texts that differ between two copies of a page, in the order of its form. */
export function changesIn(path: SettingName, before: unknown, after: unknown) {
    const [old, now] = [textsOf(path, before), textsOf(path, after)];

    return [...new Set([...now.keys(), ...old.keys()])]
        .map((place) => ({
            locale: (now.get(place) ?? old.get(place))?.locale,
            before: old.get(place)?.text ?? "",
            after: now.get(place)?.text ?? "",
        }))
        .filter((each) => each.before !== each.after);
}
