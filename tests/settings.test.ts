// Edits the pages beside the lessons, which hold what the code of the site only draws.
import { Database as Sqlite } from "bun:sqlite";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openLocal, publishedIn, type LocalDatabase, type Seed } from "../scripts/content/local-database.ts";
import { settingsOf } from "../scripts/content/published.ts";
import { sampleLessons, samplePictures, sampleSettings } from "../scripts/content/sample.ts";
import { SETTING_NAMES, type HomeContent } from "../src/lib/content/settings.ts";
import type { Page } from "../src/lib/content/types.ts";
import { answersIn, trainerCasesOf } from "../src/lib/content/trainer.ts";
import { endsSolved } from "../src/lib/solve.ts";
import type { LessonLink, SaveResult, Setting, SettingLink } from "../src/studio/lessons.ts";
import { answer } from "../src/studio/server/api.ts";
import { bundleOf } from "../src/studio/shared/pages.ts";
import { SETTINGS, changesIn, pagesIn, tidiedAll } from "../src/studio/settings.ts";

const OWNER = "owner@example.com";
const WRITER = "writer@example.com";
const seed = (): Seed => ({ lessons: sampleLessons, settings: sampleSettings, pictures: samplePictures });

let folder = "";
let db: LocalDatabase;

beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "roux-"));
    db = openLocal(join(folder, "lessons.sqlite"), OWNER, seed);
});

afterEach(() => {
    db.sqlite.close();
    rmSync(folder, { recursive: true, force: true });
});

async function ask<T>(email: string, path: string, body?: unknown): Promise<T> {
    const init = { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
    const request = new Request(`http://studio.test/api/${path}`, body === undefined ? {} : init);

    return (await (await answer(request, { db, email, site: "/", rebuild: async () => undefined })).json()) as T;
}

type Home = Setting & { content: HomeContent };

const open = (path = "home") => ask<Home>(OWNER, `setting?path=${path}`);

const save = (setting: Setting, email = OWNER) =>
    ask<SaveResult<HomeContent> & { failure?: string; detail?: string }>(email, "setting", {
        setting,
        isForced: false,
    });

const publish = (path: string, version: string, email = OWNER) =>
    ask<SettingLink[] | { failure: string; detail: string }>(email, "settings", { path, version });

describe("saving", () => {
    test("shows a change on the site only once it is published", async () => {
        const home = await open();

        home.content.title.vi = "Tiêu đề mới";
        const { version } = await save(home);

        expect(settingsOf(publishedIn(db).settings).home.title.vi).toBe("Phương pháp mẫu");
        await publish("home", version);
        expect(settingsOf(publishedIn(db).settings).home.title.vi).toBe("Tiêu đề mới");
    });

    test("joins what two people changed at different places", async () => {
        const [mine, theirs] = [await open(), await open()];

        mine.content.title.vi = "Của tôi";
        theirs.content.steps.items[1]!.name = "Của bạn";
        await save(theirs, WRITER);
        await save(mine);

        const { content } = await open();

        expect(content.title.vi).toBe("Của tôi");
        expect(content.steps.items[1]!.name).toBe("Của bạn");
    });

    test("asks when both changed the same text", async () => {
        const [mine, theirs] = [await open(), await open()];

        mine.content.title.vi = "Một";
        theirs.content.title.vi = "Hai";
        await save(theirs, WRITER);

        expect(await save(mine)).toMatchObject({ failure: "changed" });
    });

    test("only a publisher puts it on the site", async () => {
        const { version } = await open();

        expect(await publish("home", version, WRITER)).toMatchObject({ failure: "forbidden" });
    });
});

describe("what is refused", () => {
    test.each<[string, (home: HomeContent) => void]>([
        ["home: title", (home) => (home.title.vi = " ")],
        ["home: buttons.0.href", (home) => (home.buttons[0]!.href = "javascript:alert(1)")],
        ["home: solve.scramble", (home) => (home.solve.scramble = "R Q")],
        ["home: steps.items.0.cube", (home) => (home.steps.items[0]!.cube = { alg: "R Q" })],
    ])("%s", async (detail, spoil) => {
        const home = await open();

        spoil(home.content);

        expect(await save(home)).toEqual({ failure: "invalid", detail } as never);
    });

    test("drops what the page has no place for", async () => {
        const home = await open();

        Object.assign(home.content, { script: "alert(1)" });
        await save(home);

        expect((await open()).content).not.toHaveProperty("script");
    });

    test("a link to a lesson that is not on the site", async () => {
        const home = await open();

        home.content.buttons[0]!.href = "/khong-co";
        const { version } = await save(home);

        expect(await publish("home", version)).toEqual({ failure: "linking", detail: "khong-co" });
    });
});

describe("lessons these pages lead to", () => {
    test("cannot be deleted until the link is gone", async () => {
        const isFixed = async (path: string) =>
            (await ask<LessonLink[]>(OWNER, "menu")).find((each) => each.path === path)?.isFixed;

        expect(await isFixed("lse")).toBe(true);
        expect(await isFixed("nangcao")).toBe(false);

        const home = await open();

        home.content.steps.items.pop();
        const { version } = await save(home);

        // The copy on the site still has the link.
        expect(await isFixed("lse")).toBe(true);
        await publish("home", version);
        expect(await isFixed("lse")).toBe(false);
    });

    test("are found with and without a place in them", () => {
        const { home, practice } = settingsOf(sampleSettings);

        expect(pagesIn("home", home)).toContain("tongquan");
        expect(pagesIn("practice", practice)).toEqual(["cmll/all-cmll"]);
    });
});

test("counts a cube that was added in Studio among the cases to practise", () => {
    const { path, content } = sampleLessons.find((each) => each.path === "cmll/all-cmll")!;
    const { page } = bundleOf(path, content);

    expect(trainerCasesOf(page, ["T", "S"]).map(({ group }) => group)).toEqual(["T", "S"]);
    expect(trainerCasesOf(page, ["S"])).toHaveLength(1);
    // What can be ticked in Studio always has a cube to ask about.
    const { headings, names } = answersIn(page);

    expect(headings).toContain("T");
    expect([...headings, ...names].every((answer) => trainerCasesOf(page, [answer]).length > 0)).toBe(true);
});

describe("answers to practise", () => {
    const cube = (name: string) => ({ type: "figure", title: [{ text: name }] });

    const lesson = (...parts: [heading: string, ...cubes: string[]][]) =>
        ({
            blocks: parts.flatMap(([text, ...cubes]) => [{ type: "heading", runs: [{ text }] }, ...cubes.map(cube)]),
        }) as unknown as Page;

    test("are what tells a heading from the others", () => {
        const page = lesson(["CMLL O", ""], ["CMLL As - AntiSune", ""], ["CMLL S - Sune", ""]);

        expect(answersIn(page)).toEqual({ headings: ["O", "As", "S"], names: [] });
    });

    test("are the names of cubes under one heading", () => {
        const page = lesson(["Các trường hợp EO", "4/0", "3/1", "4/0"]);

        expect(answersIn(page)).toEqual({ headings: [], names: ["4/0", "3/1"] });
        expect(trainerCasesOf(page, ["4/0"])).toHaveLength(2);
    });

    test("leave out headings that are sentences", () => {
        const page = lesson(["Nhận biết", "4/0"], ["Các trường hợp EO", "3/1"]);

        expect(answersIn(page)).toEqual({ headings: [], names: ["4/0", "3/1"] });
    });

    test("are none where only one could be chosen", () => {
        expect(answersIn(lesson(["CMLL OH - Pi", "Columns"]))).toEqual({ headings: [], names: [] });
    });
});

test("the sample solve ends solved", () => {
    const { solve } = settingsOf(sampleSettings).home;

    expect(endsSolved(solve)).toBe(true);
    expect(endsSolved({ ...solve, scramble: "R" })).toBe(false);
});

test("lists every text that changed, in each language", () => {
    const { home } = settingsOf(sampleSettings);
    const next = structuredClone(home);

    next.title.en = "Another";
    next.buttons.pop();

    expect(changesIn("home", home, next)).toEqual([
        { locale: "en", before: "Sample method", after: "Another" },
        { locale: "vi", before: "Công thức", after: "" },
        { locale: "en", before: "Algorithms", after: "" },
        { locale: undefined, before: "/cmll/all-cmll", after: "" },
    ]);
});

test.each(SETTING_NAMES)("the form of %s has a place for all that is kept", (name) => {
    const content = settingsOf(sampleSettings)[name];

    expect(tidiedAll(SETTINGS[name], content)).toEqual({ ...content });
});

test("adds the pages to a database from before they were kept", () => {
    const file = join(folder, "old.sqlite");
    const old = new Sqlite(file, { create: true });

    old.run(readFileSync(new URL("../migrations/0001_lessons.sql", import.meta.url), "utf8"));
    old.close();

    // The second time finds the pages there, and must not add them again.
    const counts = [1, 2].map(() => {
        const opened = openLocal(file, OWNER, seed);
        const { length } = publishedIn(opened).settings;

        opened.sqlite.close();

        return length;
    });

    expect(counts).toEqual([SETTING_NAMES.length, SETTING_NAMES.length]);
});
