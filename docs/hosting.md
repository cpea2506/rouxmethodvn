# Hosting

Everything runs on Cloudflare, in two Workers and one database.

```mermaid
flowchart LR
    editor([Editor]) -->|signs in| studio[Studio]
    studio --> db[(Lessons in D1)]
    studio -->|publish| build[Build of the site]
    db --> build
    build --> site[Public site]
    reader([Reader]) --> site
    db -->|every week| backup[(Private R2 bucket)]
```

No secret and no id is in this repository. `.env` holds the ids on your computer, and Cloudflare holds the
secrets. The `cf` tool needs Node.js, and `bunx cf auth login` once.

## The site

The site is a Worker that only serves the files in `dist/`, set up in `cloudflare.config.ts`. Import the
repository under Workers & Pages and set:

| Setting         | Value                                     |
| --------------- | ----------------------------------------- |
| Build command   | `bun run pull && bun run ci`              |
| Build variable  | `STUDIO_DATABASE`, the id of the database |
| Deploy command  | `bun run deploy`                          |
| Preview command | `bunx cf previews deploy ./dist`          |

The build token has to be allowed to read D1. A build that fails a check leaves the site as it was.

Link previews and the sitemap name the address in `scripts/build-pages.ts`, which the build variable
`SITE_URL` replaces. To publish from your computer, run `bun run pull`, `bun run ci` and `bun run deploy`.

## Studio

Studio is a second Worker, `rouxmethodvn-studio`, behind Cloudflare Access. Only people on its list can
open any part of it. Its settings are in `.env`:

```sh
STUDIO_ACCOUNT=   # id of the Cloudflare account
STUDIO_DATABASE=  # id of the database, from `bunx cf d1 list`
STUDIO_TEAM=      # sign-in address, such as https://name.cloudflareaccess.com
STUDIO_AUDIENCE=  # audience tag of the Access application
```

1. Create the tables with `bunx cf d1 migrations apply <id>`. Repeat this for each new file in `migrations/`.
2. Add yourself as the first publisher, who can then add the others in Studio:
   `bunx cf d1 query <id> --sql "INSERT INTO people VALUES ('<your email>', 'publisher')"`
3. In Zero Trust, turn on the one-time PIN. Add an Access application for the address of Studio, with a
   policy that lists the email addresses of the owner and the editors, and nobody else.
4. Create the private bucket `rouxmethodvn-backups` in R2.
5. Run `bun run deploy:studio`, and again whenever the code of Studio changes.
6. Add two secrets to the Worker in the dashboard:
    - `DEPLOY_HOOK`, a deploy hook made under Settings > Builds of the site.
    - `BACKUP_TOKEN`, an API token that may only edit D1, which exporting asks for.

## Backup

Every Sunday night in Vietnam, Studio copies the whole database to the bucket as one file of SQL, named by
its day. The file holds the email addresses of the editors, so the bucket must stay private.

D1 can also go back to any minute of the last days by itself with `bunx cf d1 time-travel`, which is the
quicker way after a slip. The files are for what is found out later, or for a lost database.

Any SQLite program opens a file, so a single lesson can be copied out of it. To bring all of it back, make a
new database and run `bunx wrangler d1 execute <name> --remote --file <file>.sql`. D1 refuses statements over
100 KB, so take the rows of large pictures out first and add those pictures again.
