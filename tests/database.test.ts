// Lets two people work on the lessons at once, and tries what each of them may do.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openLocal, type LocalDatabase } from "../scripts/content/local-database.ts";
import { sampleLessons, samplePictures, sampleSettings } from "../scripts/content/sample.ts";
import type { Lesson, LessonBlock, Me, Person, SaveResult } from "../src/studio/lessons.ts";
import { answer } from "../src/studio/server/api.ts";
import { Lessons } from "../src/studio/server/database.ts";
import { merged, mergedLesson } from "../src/studio/shared/merge.ts";

const OWNER = "owner@example.com";
const WRITER = "writer@example.com";
const PATH = "fb/ghep-canh";

let folder = "";
let db: LocalDatabase;
let rebuilds = 0;

/** Opens a database in a folder of its own, filled with the sample lessons or from a copy. */
async function start(copy?: Uint8Array): Promise<void> {
    folder = mkdtempSync(join(tmpdir(), "roux-"));
    const file = join(folder, "lessons.sqlite");

    if (copy) {
        await Bun.write(file, copy);
    }

    db = openLocal(file, OWNER, () => ({ lessons: sampleLessons, settings: sampleSettings, pictures: samplePictures }));
}

function stop(): void {
    db.sqlite.close();
    rmSync(folder, { recursive: true, force: true });
}

// Filling a database takes a while, so each test copies one.
await start();
const image = db!.sqlite.serialize();

stop();

beforeEach(async () => {
    await start(image);
    rebuilds = 0;
});
afterEach(stop);

const ask = async <T>(email: string, path: string, body?: unknown): Promise<T> => {
    const request = new Request(`http://studio.test/api/${path}`, {
        ...(body === undefined
            ? {}
            : {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify(body),
              }),
    });

    const rebuild = async () => void (rebuilds += 1);
    const response = await answer(request, { db, email, site: "/", rebuild });

    return (await response.json()) as T;
};

const open = (email = OWNER, path = PATH) => ask<Lesson>(email, `lesson?path=${encodeURIComponent(path)}`);

const save = (email: string, lesson: Lesson, isForced = false) =>
    ask<SaveResult & { failure?: string }>(email, "save", { lesson, isForced });

const paragraphs = ({ blocks }: Pick<Lesson, "blocks">) => blocks.filter((block) => block.type === "paragraph");
const text = (value: string) => [{ text: value }];

describe("working at the same time", () => {
    test("keeps a Vietnamese and an English change of the same paragraph", async () => {
        const [mine, theirs] = [await open(), await open(WRITER)];

        paragraphs(mine)[0]!.vi = text("Câu mới");
        paragraphs(theirs)[0]!.en = text("A new sentence");

        expect(await save(WRITER, theirs)).toEqual({ version: expect.any(String) as string });
        const { content } = await save(OWNER, mine);

        expect(paragraphs(content!)[0]).toMatchObject({
            vi: text("Câu mới"),
            en: text("A new sentence"),
        });
        expect(await open()).toMatchObject(JSON.parse(JSON.stringify(content)) as object);
    });

    test("keeps a new block of each person, and a translation of what moved", async () => {
        const [mine, theirs] = [await open(), await open(WRITER)];

        const fresh = (vi: string): LessonBlock => ({
            type: "paragraph",
            look: null,
            vi: text(vi),
            en: null,
        });

        mine.blocks.unshift(fresh("Của tôi"));
        theirs.blocks.unshift(fresh("Của bạn"));
        const last = paragraphs(theirs).at(-1)!;

        last.en = text("Moved along");

        await save(WRITER, theirs);
        const { content } = await save(OWNER, mine);

        expect(
            paragraphs(content!)
                .slice(0, 2)
                .map(({ vi }) => vi),
        ).toEqual([text("Của bạn"), text("Của tôi")]);
        expect(paragraphs(content!).at(-1)!.en).toEqual(text("Moved along"));
        expect(content!.blocks).toHaveLength(mine.blocks.length + 1);
    });

    test("stops when both changed the same text, unless one is told to win", async () => {
        const [mine, theirs] = [await open(), await open(WRITER)];

        paragraphs(mine)[0]!.vi = text("Bản của tôi");
        paragraphs(theirs)[0]!.vi = text("Bản của bạn");
        theirs.banner.en = "Kept";
        await save(WRITER, theirs);

        expect((await save(OWNER, mine)).failure).toBe("changed");
        const { content } = await save(OWNER, mine, true);

        expect(paragraphs(content!)[0]!.vi).toEqual(text("Bản của tôi"));
        expect(content!.banner.en).toBe("Kept");
    });

    test("gives cubes that two people added ids of their own", async () => {
        const [mine, theirs] = [await open(), await open(WRITER)];

        const cube = (alg: string): LessonBlock => ({
            type: "grid",
            cubes: [
                {
                    type: "cube",
                    id: "new-c1",
                    fields: { alg },
                    enTitle: "",
                    enAlgs: null,
                },
            ],
        });

        mine.blocks.push(cube("R U R'"));
        theirs.blocks.push(cube("F U F'"));
        await save(WRITER, theirs);
        const { content } = await save(OWNER, mine);

        const added = content!.blocks.slice(-2).flatMap((b) => (b.type === "grid" ? b.cubes : []));

        expect(added.map(({ id, fields }) => [id, fields?.alg])).toEqual([
            ["new-c1", "F U F'"],
            ["new-c1-2", "R U R'"],
        ]);
    });

    test("saves both when the requests cross", async () => {
        const [mine, theirs] = [await open(), await open(WRITER)];

        paragraphs(mine)[0]!.vi = text("Một");
        paragraphs(theirs)[0]!.en = text("One");
        const results = await Promise.all([save(OWNER, mine), save(WRITER, theirs)]);

        expect(results.map(({ failure }) => failure)).toEqual([undefined, undefined]);
        expect(paragraphs(await open())[0]).toMatchObject({ vi: text("Một"), en: text("One") });
    });
});

describe("merging", () => {
    const block = (vi: string, en: string | null = null) => ({
        type: "paragraph",
        vi: text(vi),
        en: en === null ? null : text(en),
    });

    const page = (...blocks: object[]) => ({ blocks });

    test("takes out what one person deleted", () => {
        const base = page(block("a"), block("b"), block("c"));

        const { value, clashes } = merged(
            base,
            page(block("a"), block("c")),
            page(block("a"), block("b"), block("c", "see")),
        );

        expect(clashes).toBe(0);
        expect(value).toEqual(page(block("a"), block("c", "see")));
    });

    test("notices text that was changed by one and deleted by the other", () => {
        const base = page(block("a"), block("b"));
        const changed = page(block("a"), block("b", "bee"));

        expect(merged(base, page(block("a")), changed).clashes).toBe(1);
        expect(merged(base, changed, page(block("a")))).toEqual({ value: changed, clashes: 1 });
    });

    test("keeps one copy of a block that both moved, where I put it", () => {
        const base = page(block("a", "x"), block("b"), block("c"), block("d"));
        const mine = page(block("b"), block("c"), block("d"), block("a", "x"));
        const theirs = page(block("b"), block("a", "x"), block("c"), block("d"));

        expect(merged(base, mine, theirs)).toEqual({ value: mine, clashes: 0 });
    });

    test("changes a block where the other person moved it", () => {
        const base = page(block("a"), block("b"), block("c"));
        const moved = page(block("b"), block("c"), block("a"));
        const translated = page(block("a", "ay"), block("b"), block("c"));
        const both = { value: page(block("b"), block("c"), block("a", "ay")), clashes: 0 };

        expect(merged(base, moved, translated)).toEqual(both);
        expect(merged(base, translated, moved)).toEqual(both);
    });

    test("notices a text that both split", () => {
        const base = page(block("one two"), block("b"));
        const mine = page(block("one"), block("two"), block("b"));
        const theirs = page(block("one "), block("two!"), block("b"));

        expect(merged(base, mine, theirs)).toEqual({ value: mine, clashes: 1 });
    });

    test("lets one rename a lesson while another translates its name", () => {
        const lesson = (vi: string, en: string) => ({
            title: { vi, en },
            banner: { vi: "", en: "" },
            blocks: [],
        });

        const { value, clashes } = mergedLesson(
            lesson("Bài", "Bài"),
            lesson("Bài mới", "Bài mới"),
            lesson("Bài", "Lesson"),
        );

        expect(clashes).toBe(0);
        expect(value.title).toEqual({ vi: "Bài mới", en: "Lesson" });
    });

    test("joins changes inside one list", () => {
        const list = (...items: object[]) => page({ type: "list", start: 1, items });
        const item = (vi: string, en: string | null = null) => ({ vi: text(vi), en: en && text(en) });

        const { value, clashes } = merged(
            list(item("a"), item("b")),
            list(item("a"), item("b"), item("c")),
            list(item("a", "ay"), item("b")),
        );

        expect(clashes).toBe(0);
        expect(value).toEqual(list(item("a", "ay"), item("b"), item("c")));
    });
});

describe("who may do what", () => {
    test("lets an editor save, and only a publisher publish", async () => {
        const lesson = await open(WRITER);

        paragraphs(lesson)[0]!.vi = text("Bản nháp");
        const { version } = await save(WRITER, lesson);

        const refused = await ask(WRITER, "publish", { path: PATH, version });

        expect(refused).toMatchObject({ failure: "forbidden" });

        for (const path of ["menu", "remove", "people"]) {
            expect(await ask(WRITER, path, {})).toMatchObject({ failure: "forbidden" });
        }

        expect(await ask(WRITER, "people")).toMatchObject({ failure: "forbidden" });
        expect(rebuilds).toBe(0);

        const [before] = (await new Lessons(db).menu()).filter(({ path }) => path === PATH);

        expect(before!.published).not.toBe(version);
        expect(before!.author).toBe(WRITER);

        await ask(OWNER, "publish", { path: PATH, version });
        const [after] = (await new Lessons(db).menu()).filter(({ path }) => path === PATH);

        expect(after!.published).toBe(version);
        expect(rebuilds).toBe(1);
    });

    test("publishes only what the publisher has seen", async () => {
        const seen = await open();
        const lesson = await open(WRITER);

        lesson.banner.vi = "Muộn hơn";
        await save(WRITER, lesson);

        const late = await ask(OWNER, "publish", { path: PATH, version: seen.version });

        expect(late).toMatchObject({ failure: "meanwhile" });
    });

    test("changes a role, but keeps one publisher", async () => {
        expect(await ask<Me>(WRITER, "me")).toMatchObject({ role: "editor" });
        await ask<Person[]>(OWNER, "people", { email: ` ${WRITER.toUpperCase()}`, role: "publisher" });
        expect(await ask<Me>(WRITER, "me")).toMatchObject({ role: "publisher" });

        await ask(OWNER, "people", { email: OWNER, role: "editor" });
        const last = await ask(WRITER, "people", { email: WRITER, role: "editor" });

        expect(last).toMatchObject({ failure: "lastPublisher" });
    });

    test("keeps one publisher when two step down at once", async () => {
        await ask(OWNER, "people", { email: WRITER, role: "publisher" });
        await Promise.all([OWNER, WRITER].map((email) => ask(email, "people", { email, role: "editor" })));

        const people = await new Lessons(db).people();

        expect(people.filter(({ role }) => role === "publisher")).toHaveLength(1);
    });

    test("does not publish a link to a lesson that is not on the site", async () => {
        const title = { vi: "Bài nháp", en: "" };
        const { path } = await ask<{ path: string }>(OWNER, "create", { title, parent: "fb" });
        const lesson = await open();

        paragraphs(lesson)[0]!.vi = [{ text: "xem", href: `/${path}` }];
        const { version } = await save(OWNER, lesson);

        const refused = await ask(OWNER, "publish", { path: PATH, version });

        expect(refused).toEqual({ failure: "linking", detail: path });
    });

    test("turns away other websites and forms", async () => {
        const from = (headers: Record<string, string>) =>
            answer(new Request("http://studio.test/api/save", { method: "POST", headers, body: "{}" }), {
                db,
                email: OWNER,
                site: "/",
                rebuild: async () => undefined,
            });

        expect((await from({ origin: "http://evil.test" })).status).toBe(403);
        expect((await from({ "content-type": "text/plain" })).status).toBe(409);
    });
});

describe("the menu", () => {
    test("adds, orders and removes a lesson", async () => {
        const title = { vi: "Bài thử nghiệm", en: "" };
        const { path } = await ask<{ path: string }>(WRITER, "create", { title, parent: "fb" });

        expect(path).toBe("fb/bai-thu-nghiem");

        const paths = (await new Lessons(db).menu()).map((each) => each.path);
        const next = paths[paths.indexOf(path) + 1]!;

        expect(next).toBe("sb");
        expect(await ask(OWNER, "create", { title, parent: "fb" })).toMatchObject({
            failure: "exists",
        });

        await ask(OWNER, "menu", { paths: paths.toReversed() });
        expect((await new Lessons(db).menu()).map((each) => each.path)).toEqual(paths.toReversed());

        const { version } = await open(OWNER, path);

        await ask(OWNER, "remove", { path, version });
        expect((await new Lessons(db).menu()).some((each) => each.path === path)).toBe(false);
    });

    test("puts a new lesson last, also after another one was deleted", async () => {
        const create = (vi: string) => ask<{ path: string }>(OWNER, "create", { title: { vi, en: "" }, parent: "" });
        const first = await create("Một thử");

        await create("Hai thử");
        const { version } = await open(OWNER, first.path);

        await ask(OWNER, "remove", { path: first.path, version });
        const { path } = await create("Ba thử");

        expect((await new Lessons(db).menu()).at(-1)!.path).toBe(path);
    });

    test("makes a lesson once when two people ask at the same time", async () => {
        const body = { title: { vi: "Cùng lúc", en: "" }, parent: "" };
        const results = await Promise.all([OWNER, WRITER].map((email) => ask(email, "create", body)));

        expect(results).toContainEqual({ path: "cung-luc" });
        expect(results).toContainEqual({ failure: "exists", detail: "" });
    });

    test("keeps a lesson that others link to, or that the site needs", async () => {
        const { version } = await open();
        const linked = await ask(OWNER, "remove", { path: PATH, version });

        expect(linked).toEqual({ failure: "linked", detail: "fb/khoi-vuong" });
        expect(await ask(OWNER, "remove", { path: "fb", version })).toMatchObject({ failure: "fixed" });
    });
});

describe("colours", () => {
    test("a section and a box keep the ones they were given", async () => {
        const lesson = await open();

        lesson.color = "pink";
        lesson.blocks.push({ type: "paragraph", look: "note", color: "teal", vi: text("Ghi chú"), en: null });
        await save(OWNER, lesson);

        const kept = await open();

        expect(kept.color).toBe("pink");
        expect(kept.blocks.at(-1)).toMatchObject({ look: "note", color: "teal" });
    });

    test("one person can change a colour while another writes", () => {
        const lesson = (vi: string, color?: string) => ({
            title: { vi, en: "" },
            banner: { vi: "", en: "" },
            ...(color ? { color } : {}),
            blocks: [],
        });

        const { value, clashes } = mergedLesson(lesson("Bài"), lesson("Bài", "pink"), lesson("Bài mới"));

        expect(clashes).toBe(0);
        expect(value).toMatchObject({ color: "pink", title: { vi: "Bài mới" } });
    });
});

describe("what is refused", () => {
    test.each([
        ["a script as a link", { type: "paragraph", look: null, vi: [{ text: "x", href: "javascript:1" }], en: null }],
        [
            "a link that a browser reads as another website",
            { type: "paragraph", look: null, vi: [{ text: "x", href: "/\\evil.test" }], en: null },
        ],
        [
            "a heading whose id ends its tag",
            { type: "heading", level: 2, id: '"><script>', vi: [{ text: "x" }], en: null },
        ],
        ["a block that no page knows", { type: "html", html: "<b>" }],
        ["an embed that is no address", { type: "embed", src: "javascript:alert(1)", openUrl: "" }],
        ["a colour that ends its style", { type: "paragraph", look: "note", color: "red;}", vi: [], en: null }],
        [
            "a cube that is not made of texts",
            {
                type: "grid",
                cubes: [{ type: "cube", id: "a", fields: { alg: ["R"] } as never, enTitle: "", enAlgs: null }],
            },
        ],
        [
            "a cube with a part of its own",
            { type: "grid", cubes: [{ type: "cube", id: "a", fields: { src: "x" }, enTitle: "", enAlgs: null }] },
        ],
        ["a picture nobody added", { type: "image", file: "nope.png", alt: { vi: "", en: "" }, size: null }],
    ] as [string, object][])("%s", async (_name, block) => {
        const lesson = await open();

        lesson.blocks.push(block as LessonBlock);
        expect((await save(OWNER, lesson)).failure).toBe("invalid");
    });

    test("a picture is kept once and comes back whole", async () => {
        const bytes = crypto.getRandomValues(new Uint8Array(5000));
        const host = { db, email: WRITER, site: "/", rebuild: async () => undefined };

        const send = async () => {
            const request = new Request("http://studio.test/api/picture?name=Ảnh thử.PNG", {
                method: "POST",
                headers: { "content-type": "image/png" },
                body: bytes,
            });

            return (await (await answer(request, host)).json()) as { file: string };
        };

        const { file } = await send();

        expect(await send()).toEqual({ file });
        expect(file).toMatch(/^anh-thu-[0-9a-f]{10}\.png$/);

        const back = await answer(new Request(`http://studio.test/media/${file}`), host);

        expect(new Uint8Array(await back.arrayBuffer())).toEqual(bytes);
    });
});
