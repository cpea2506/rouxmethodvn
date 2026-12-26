// Answers the requests of Studio, wherever it runs.
import { slug } from "../../lib/text.ts";
import type { Localized } from "../../lib/types.ts";
import { MAX_PICTURE, ROLES, StudioError, type Lesson, type Me, type Role, type Setting } from "../lessons.ts";
import { Lessons } from "./database.ts";
import type { Database } from "./drafts.ts";
import { findWebsite } from "./embeds.ts";
import { SettingPages } from "./settings.ts";

interface Host {
    db: Database;
    /** Email address of the person, who has signed in before the request gets here. */
    email: string;
    /** Address of the public site. */
    site: string;
    rebuild: () => Promise<void>;
}

const PICTURES: Record<string, string> = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/gif": "gif",
    "image/webp": "webp",
};

/** Stores a picture under its own fingerprint, so adding it twice keeps one. */
async function addPicture(request: Request, lessons: Lessons, email: string) {
    const type = request.headers.get("content-type") ?? "";
    const extension = Object.hasOwn(PICTURES, type) && PICTURES[type];
    const bytes = await request.arrayBuffer();

    if (!extension || !bytes.byteLength || bytes.byteLength > MAX_PICTURE) {
        throw new StudioError("picture");
    }

    const name = new URL(request.url).searchParams.get("name") ?? "";
    const print = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)).slice(0, 5);
    const mark = [...print].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    const file = `${slug(name.replace(/\.\w+$/, "")) || "picture"}-${mark}.${extension}`;

    await lessons.addPicture(file, type, bytes, email);

    return { file };
}

async function picture(lessons: Lessons, name: string): Promise<Response> {
    let file = "";

    try {
        file = decodeURIComponent(name);
    } catch {
        // An address nobody could have got from Studio, so it is as good as a missing picture.
    }

    const found = file && (await lessons.picture(file));

    if (!found) {
        return new Response("Not found", { status: 404 });
    }

    return new Response(found.bytes, {
        headers: {
            "content-type": found.type,
            "cache-control": "private, max-age=31536000, immutable",
            "x-content-type-options": "nosniff",
        },
    });
}

/** Reads a change sent as JSON, which a form on another website cannot send. */
async function bodyOf<T>(request: Request): Promise<T> {
    if (request.headers.get("content-type") !== "application/json") {
        throw new StudioError("invalid", "content type");
    }

    return (await request.json()) as T;
}

async function work(request: Request, host: Host): Promise<unknown> {
    const { pathname, searchParams } = new URL(request.url);
    const site = new URL(host.site, request.url);
    const own = [site.host, new URL(request.url).host];
    const lessons = new Lessons(host.db, own);
    const settings = new SettingPages(host.db);
    const { email } = host;
    const body = <T>() => bodyOf<T>(request);

    const publisher = async () => {
        if ((await lessons.roleOf(email)) !== "publisher") {
            throw new StudioError("forbidden");
        }
    };

    switch (`${request.method} ${pathname}`) {
        case "GET /api/me":
            return { email, role: await lessons.roleOf(email), site: host.site } satisfies Me;
        case "GET /api/menu":
            return lessons.menu();
        case "GET /api/lesson":
            return lessons.open(searchParams.get("path") ?? "", searchParams.get("version") ?? undefined);
        case "POST /api/save": {
            const { lesson, isForced } = await body<{ lesson: Lesson; isForced: boolean }>();

            return lessons.save(lesson, email, isForced);
        }
        case "GET /api/settings":
            return settings.links();
        case "GET /api/setting":
            return settings.open(searchParams.get("path") ?? "", searchParams.get("version") ?? undefined);
        case "POST /api/setting": {
            const { setting, isForced } = await body<{ setting: Setting; isForced: boolean }>();

            return settings.save(setting, email, isForced);
        }
        case "POST /api/create": {
            const { title, parent } = await body<{ title: Localized<string>; parent: string }>();

            return { path: await lessons.create(title, parent, email) };
        }
        case "POST /api/picture":
            return addPicture(request, lessons, email);
        case "POST /api/embed":
            return { address: await findWebsite((await body<{ address: string }>()).address, site, own) };

        // From here on the public site changes, or who may change it.
        case "POST /api/menu":
            await publisher();
            await lessons.reorder((await body<{ paths: string[] }>()).paths);
            await host.rebuild();

            return lessons.menu();
        case "POST /api/remove": {
            await publisher();
            const { path, version } = await body<{ path: string; version: string }>();

            await lessons.remove(path, version);
            await host.rebuild();

            return lessons.menu();
        }
        case "POST /api/publish": {
            await publisher();
            const { path, version } = await body<{ path: string; version: string }>();

            await lessons.publish(path, version);
            await host.rebuild();

            return lessons.menu();
        }
        case "POST /api/settings": {
            await publisher();
            const { path, version } = await body<{ path: string; version: string }>();

            await settings.publish(path, version);
            await host.rebuild();

            return settings.links();
        }
        case "GET /api/people":
            await publisher();

            return lessons.people();
        case "POST /api/people": {
            await publisher();
            const person = await body<{ email: string; role: Role }>();
            const address = person.email.trim().toLowerCase();

            if (!/^[^\s@]+@[^\s@]+$/.test(address) || !ROLES.includes(person.role)) {
                throw new StudioError("invalid", "email");
            }

            await lessons.setRole(address, person.role);

            return lessons.people();
        }
        default:
            return new Response("Not found", { status: 404 });
    }
}

export async function answer(request: Request, host: Host): Promise<Response> {
    const { origin, pathname } = new URL(request.url);

    // Other websites could otherwise reach this server through the browser of a signed-in person.
    if ((request.headers.get("origin") ?? origin) !== origin) {
        return new Response("Forbidden", { status: 403 });
    }

    try {
        if (pathname.startsWith("/media/")) {
            return await picture(new Lessons(host.db), pathname.slice(7));
        }

        const result = await work(request, host);

        return result instanceof Response ? result : Response.json(result ?? null);
    } catch (error) {
        if (error instanceof StudioError) {
            return Response.json({ failure: error.failure, detail: error.message }, { status: 409 });
        }

        console.error(error);

        return Response.json({ failure: "server", detail: "" }, { status: 500 });
    }
}
