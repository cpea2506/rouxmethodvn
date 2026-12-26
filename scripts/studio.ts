// Serves the lesson editor beside the site, with the lessons in a database on this computer.
import site from "../index.html";
import studio from "../src/studio/index.html";
import { StudioError } from "../src/studio/lessons.ts";
import { answer } from "../src/studio/server/api.ts";
import { openLocal, publishedIn } from "./content/local-database.ts";
import { publishedPictures, readPublished, revisionsOf, writePublished } from "./content/published.ts";

const PORT = Number(process.env.PORT ?? 3100);
const HOSTS = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`]);
const ROOT = `${import.meta.dir}/..`;
/** Who works here. `STUDIO_EMAIL` stands in for another person, to try working together. */
const OWNER = "owner@localhost";
const email = process.env.STUDIO_EMAIL ?? OWNER;

const db = openLocal(`${ROOT}/content/studio.sqlite`, OWNER, () => ({
    ...readPublished(),
    pictures: publishedPictures(),
}));

let queue: Promise<unknown> = Promise.resolve();

/** Builds the site data from what is published, one build at a time. */
function rebuild(): Promise<void> {
    const turn = queue.then(async () => {
        writePublished(publishedIn(db));

        const build = Bun.spawn(["bun", "scripts/build-content.ts"], {
            cwd: ROOT,
            stdin: "ignore",
            stdout: "ignore",
            stderr: "pipe",
        });

        const output = await new Response(build.stderr).text();

        if ((await build.exited) === 0) {
            return;
        }

        // Bun prints the code around an error, while its message is one line.
        const line = output.split("\n").find((each) => each.startsWith("error:"));

        throw new StudioError("build", line ?? output.slice(-600));
    });

    queue = turn.catch(() => undefined);

    return turn;
}

function respond(request: Request): Response | Promise<Response> {
    // Turns away other websites that point their own name at this computer.
    if (!HOSTS.has(request.headers.get("host") ?? "")) {
        return new Response(null, { status: 403 });
    }

    return answer(request, { db, email, site: "/", rebuild });
}

const server = Bun.serve({
    hostname: "127.0.0.1",
    port: PORT,
    // Publishing rebuilds the site data, which can outlast the default.
    idleTimeout: 120,
    // Bundles again on each page load, so a published lesson shows up without a restart.
    development: { hmr: false },
    routes: {
        "/studio": studio,
        "/studio/*": studio,
        "/*": site,
        "/media/*": respond,
        "/api/*": respond,
        "/release.json": () => Response.json(revisionsOf(publishedIn(db))),
    },
});

console.log(`Lesson editor: ${server.url}studio`);
