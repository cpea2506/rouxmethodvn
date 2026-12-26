# Roux Method VN

Svelte 5 static site built with Bun. Use `bun`, never npm or vite. The repository is public and holds only code.

## Commands

- `bun install --frozen-lockfile` first if a package such as `sass` is missing.
- `bun run pull && bun run content` fetches the published lessons. `bun run sample` puts made-up ones in place instead.
- `bun run studio` opens the lesson editor on port 3100, on the local `content/studio.sqlite`.
- `bun run ci` before calling work done. It runs every check and the build.

## Hard rules

- Lessons live in the Cloudflare database and change only in Studio. Never commit `content/` or `src/content/`.
- Never change the database on Cloudflare without asking.
- Never commit secrets. `bun run check:tracked` looks for them.
- Vietnamese lesson text stays untouched except real formatting fixes. Ask before changing a word. English may be fixed freely.
- Commit or push only when asked. One short imperative line, no body, no co-author.

## Easy to break

- No lesson, cube id or solving method is named in code. A fact about one lesson is a setting of it in Studio.
- Code draws and the database decides. Page texts, links, colours and which lesson a page uses are set in Studio, never in code.
- `src/studio/settings.ts` lists what the home, contact and practice pages hold. Their form and their checks both follow it.
- `verify` prints known `WARN` lines and still passes. New ones need a look.

## Interface

- The public lesson page is the standard. Anything Studio shows as well shares its source, a component in `src/lib` or a mixin in `src/styles/_mixins.scss`, and is never copied.
- What opens must close as smoothly and turn around halfway. Use the `away` and `here` mixins, not `@keyframes`, and `pressable` for buttons.
- Every action needs a 44px target on touch where there is room, and Escape closes what is on top.
- No unnecessary elements, nothing jumps, and a short word or notation beats a long label.
- An icon stands alone only when it is widely known or named nearby. A state, a rare action or a risky one gets a word.
- Name a button that has only an icon in `aria-label` and `data-tip`, never in `title`, which phones and keyboards do not show.
- Keep the words cubers use. The star is reserved for favourites, so recommended is a thumbs-up and learned is a tick.

## Read when needed

- Changing code, comments or commits: `CONTRIBUTING.md`
- The cube, Studio, hosting: `docs/`
- Styling: `src/styles/_tokens.scss` for colours, `src/styles/_mixins.scss` for breakpoints and motion
- Interface text, in both languages: `src/lib/messages.ts`
