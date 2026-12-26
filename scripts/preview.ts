// Serves dist/ the way Cloudflare does, with the page for errors at an unknown address.
import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve, sep } from "node:path";

const DIST = resolve("./dist");

/** Returns the file at an address, unless it cannot be read or lies outside of dist/. */
function fileAt(pathname: string): string | undefined {
    try {
        const file = resolve(DIST, decodeURIComponent(pathname.slice(1)));

        return file === DIST || file.startsWith(DIST + sep) ? file : undefined;
    } catch {
        return undefined;
    }
}

/** The rules of `_headers`, as an address that may end with `*` and what is sent for it. */
const rules = readFileSync(`${DIST}/_headers`, "utf8")
    .split(/\n(?=\/)/)
    .map((rule) => rule.trim().split(/\n\s*/))
    .map(([address = "", ...lines]) => ({ address, headers: lines.map((line) => line.split(/: (.*)/).slice(0, 2)) }));

const headersOf = (pathname: string): [string, string][] =>
    rules
        .filter(({ address }) =>
            address.endsWith("*") ? pathname.startsWith(address.slice(0, -1)) : pathname === address,
        )
        .flatMap(({ headers }) => headers as [string, string][]);

const server = Bun.serve({
    hostname: "127.0.0.1",
    port: Number(process.env.PORT ?? 4173),
    fetch(request) {
        const { pathname } = new URL(request.url);
        const file = fileAt(pathname);
        const headers = headersOf(pathname);

        if (file && existsSync(file)) {
            if (!statSync(file).isDirectory()) {
                return new Response(Bun.file(file), { headers });
            }

            if (!pathname.endsWith("/")) {
                return Response.redirect(`${pathname}/`);
            }

            if (existsSync(`${file}/index.html`)) {
                return new Response(Bun.file(`${file}/index.html`), { headers });
            }
        }

        return new Response(Bun.file(`${DIST}/404.html`), { status: 404, headers });
    },
});

console.log(`Serving dist/ at ${server.url}`);
