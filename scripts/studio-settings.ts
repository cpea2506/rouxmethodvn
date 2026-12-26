// Names what Studio uses on Cloudflare, from `.env` or the build variables. docs/hosting.md lists them.

type Name = "STUDIO_ACCOUNT" | "STUDIO_DATABASE" | "STUDIO_TEAM" | "STUDIO_AUDIENCE";

export function setting(name: Name): string {
    const value = process.env[name];

    if (!value) {
        throw new Error(`${name} is not set in .env`);
    }

    return value;
}
