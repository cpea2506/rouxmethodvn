// Fetches what is published from the database on the web, before the site is built from them.
import { picturesIn } from "../src/studio/server/rules.ts";
import { isSettingName } from "../src/lib/content/settings.ts";
import type { Stored } from "../src/studio/shared/pages.ts";
import { settingsOf, writePublished } from "./content/published.ts";
import { setting } from "./studio-settings.ts";

/** Bytes of a picture in one value, which the database sends as twice as many letters. */
const PART = 700_000;
/** Parts asked for at once, which keeps an answer to a few megabytes. */
const GROUP = 4;
/** Started without `bunx`, which on Cloudflare's build machines splits the query at its spaces. */
const CF = ["node", "node_modules/cf/bin/cf"];

interface Answer {
    results: { rows: (string | number)[][] };
}

async function ask(sql: string): Promise<(string | number)[][]> {
    const query = Bun.spawn([...CF, "d1", "raw", setting("STUDIO_DATABASE"), ...process.argv.slice(2), "--sql", sql], {
        stdin: "ignore",
        stdout: "pipe",
        stderr: "inherit",
    });

    const output = await new Response(query.stdout).text();

    if ((await query.exited) !== 0) {
        throw new Error("The database did not answer");
    }

    return (JSON.parse(output) as Answer[]).flatMap(({ results }) => results.rows);
}

const rows = await ask(
    `SELECT l.path, r.id, r.created, r.content FROM lessons l
   JOIN revisions r ON r.id = l.published ORDER BY l.position`,
);

if (!rows.length) {
    throw new Error("No lesson is published, so the site would be empty");
}

const lessons = rows.map(([path, revision, created, content]) => ({
    path: String(path),
    revision: Number(revision),
    created: String(created),
    content: JSON.parse(String(content)) as Stored,
}));

const settings = (
    await ask("SELECT s.path, r.id, r.content FROM settings s JOIN revisions r ON r.id = s.published")
).flatMap(([name, revision, content]) => {
    const path = String(name);

    return isSettingName(path)
        ? [{ path, revision: Number(revision), content: JSON.parse(String(content)) as unknown }]
        : [];
});

// Stops here rather than later, while the files from the last time are still whole.
settingsOf(settings);

const files = [...new Set(lessons.flatMap(({ content }) => picturesIn(content.blocks)))];

const sizes = new Map(
    (await ask("SELECT file, length(bytes) FROM pictures")).map(([file, size]) => [String(file), Number(size)]),
);

const parts = files.flatMap((file) => {
    const size = sizes.get(file);

    if (!size) {
        throw new Error(`The picture ${file} is missing`);
    }

    return Array.from({ length: Math.ceil(size / PART) }, (_, i) => ({ file, start: i * PART + 1 }));
});

const found = new Map<string, Buffer>();

for (let i = 0; i < parts.length; i += GROUP) {
    const selects = parts
        .slice(i, i + GROUP)
        .map(
            ({ file, start }) =>
                `SELECT file, ${start}, hex(substr(bytes, ${start}, ${PART})) FROM pictures WHERE file = '${file}'`,
        );

    for (const [file, start, hex] of await ask(selects.join(" UNION ALL "))) {
        found.set(`${file} ${start}`, Buffer.from(String(hex), "hex"));
    }
}

const pictures = files.map((file) => ({
    file,
    bytes: Buffer.concat(
        parts
            .filter((part) => part.file === file)
            .map(({ start }) => {
                const bytes = found.get(`${file} ${start}`);

                if (!bytes) {
                    throw new Error(`A part of the picture ${file} is missing`);
                }

                return bytes;
            }),
    ),
}));

writePublished({ lessons, settings, pictures });
console.log(`Fetched ${lessons.length} lessons and ${pictures.length} pictures`);
