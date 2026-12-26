// Keeps the lesson database of this computer, which behaves like the one on Cloudflare.
import { Database as Sqlite, type SQLQueryBindings } from "bun:sqlite";
import { existsSync, readFileSync, readdirSync, rmSync } from "node:fs";
import type { Database, Statement } from "../../src/studio/server/drafts.ts";
import type { SettingName } from "../../src/lib/content/settings.ts";
import type { Stored } from "../../src/studio/shared/pages.ts";
import { picturesIn } from "../../src/studio/server/rules.ts";
import type { Picture, Published, PublishedSetting } from "./published.ts";

const ROOT = new URL("../../", import.meta.url);
const TYPES: Record<string, string> = { jpg: "image/jpeg" };
/** Who wrote the lessons that a new database starts with. */
const AUTHOR = "content";

class LocalStatement implements Statement {
    constructor(
        private readonly db: Sqlite,
        private readonly sql: string,
        private readonly values: SQLQueryBindings[] = [],
    ) {}

    bind(...values: unknown[]): LocalStatement {
        const kept = values.map((each) => (each instanceof ArrayBuffer ? new Uint8Array(each) : each));

        return new LocalStatement(this.db, this.sql, kept as SQLQueryBindings[]);
    }

    run<T>(): { results: T[] } {
        return { results: this.db.query(this.sql).all(...this.values) as T[] };
    }

    all = async <T>(): Promise<{ results: T[] }> => this.run<T>();
    first = async <T>(): Promise<T | null> => this.run<T>().results[0] ?? null;
}

export class LocalDatabase implements Database {
    readonly sqlite: Sqlite;

    constructor(file: string) {
        this.sqlite = new Sqlite(file, { create: true, strict: true });
        this.sqlite.run("PRAGMA foreign_keys = ON");
        // Another Studio on this computer may be writing at the same moment.
        this.sqlite.run("PRAGMA busy_timeout = 2000");
    }

    prepare = (sql: string): Statement => new LocalStatement(this.sqlite, sql);

    batch = async <T>(statements: Statement[]): Promise<{ results: T[] }[]> =>
        this.sqlite.transaction(() => statements.map((each) => (each as LocalStatement).run<T>()))();
}

export interface Seed extends Published {
    pictures: Picture[];
}

const MIGRATIONS = new URL("migrations/", ROOT);

/** Runs the migrations a database has not had yet, which one from before they were counted had one of. */
function migrate(sqlite: Sqlite, isNew: boolean): void {
    const files = readdirSync(MIGRATIONS).sort();
    const { user_version: count } = sqlite.query("PRAGMA user_version").get() as { user_version: number };

    for (const file of files.slice(isNew ? 0 : Math.max(count, 1))) {
        sqlite.run(readFileSync(new URL(file, MIGRATIONS), "utf8"));
    }

    sqlite.run(`PRAGMA user_version = ${files.length}`);
}

function addSettings(sqlite: Sqlite, settings: PublishedSetting[]): void {
    for (const { path, content } of settings) {
        const { lastInsertRowid: id } = sqlite
            .query("INSERT INTO revisions (path, author, content) VALUES (?, ?, ?)")
            .run(path, AUTHOR, JSON.stringify(content));

        sqlite.query("INSERT INTO settings VALUES (?, ?, ?)").run(path, id, id);
    }
}

/** Makes the tables and fills them with pages that count as published. */
function fill({ sqlite }: LocalDatabase, publisher: string, { lessons, settings, pictures }: Seed): void {
    sqlite.transaction(() => {
        migrate(sqlite, true);

        for (const [i, { path, created, content }] of lessons.entries()) {
            const { lastInsertRowid: id } = sqlite
                .query("INSERT INTO revisions (path, author, created, content) VALUES (?, ?, ?, ?)")
                .run(path, AUTHOR, created, JSON.stringify(content));

            sqlite.query("INSERT INTO lessons VALUES (?, ?, ?, ?)").run(path, i, id, id);
        }

        addSettings(sqlite, settings);

        for (const { file, bytes } of pictures) {
            const extension = file.split(".").at(-1) ?? "";

            sqlite
                .query("INSERT INTO pictures (file, type, author, bytes) VALUES (?, ?, ?, ?)")
                .run(file, TYPES[extension] ?? `image/${extension}`, AUTHOR, bytes);
        }

        sqlite.query("INSERT INTO people VALUES (?, 'publisher')").run(publisher);
    })();
}

/** Brings a database from an earlier version up to date, with the pages it could not hold before. */
function upgrade({ sqlite }: LocalDatabase, seed: () => Seed): void {
    sqlite.transaction(() => {
        migrate(sqlite, false);

        if (!sqlite.query("SELECT 1 FROM settings").get()) {
            addSettings(sqlite, seed().settings);
        }
    })();
}

/** Opens the database, filling it the first time. */
export function openLocal(file: string, publisher: string, seed: () => Seed): LocalDatabase {
    const isNew = !existsSync(file);
    const database = new LocalDatabase(file);

    try {
        if (isNew) {
            fill(database, publisher, seed());
        } else {
            upgrade(database, seed);
        }
    } catch (error) {
        // Half a database would pass for a whole one the next time.
        database.sqlite.close();

        if (isNew) {
            rmSync(file, { force: true });
        }

        throw error;
    }

    return database;
}

export function publishedIn({ sqlite }: LocalDatabase): Seed {
    const rows = sqlite
        .query<{ path: string; revision: number; created: string; content: string }, []>(
            `SELECT l.path, r.id AS revision, r.created, r.content FROM lessons l
       JOIN revisions r ON r.id = l.published ORDER BY l.position`,
        )
        .all();

    const lessons = rows.map((row) => ({ ...row, content: JSON.parse(row.content) as Stored }));

    const settings = sqlite
        .query<{ path: SettingName; revision: number; content: string }, []>(
            "SELECT s.path, r.id AS revision, r.content FROM settings s JOIN revisions r ON r.id = s.published",
        )
        .all()
        .map((row) => ({ ...row, content: JSON.parse(row.content) as unknown }));

    const files = new Set(lessons.flatMap(({ content }) => picturesIn(content.blocks)));

    return {
        lessons,
        settings,
        pictures: sqlite
            .query<Picture, []>("SELECT file, bytes FROM pictures")
            .all()
            .filter(({ file }) => files.has(file)),
    };
}
