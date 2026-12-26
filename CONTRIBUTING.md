# Contributing

Thank you for helping. Small, focused changes are the easiest to review.

## Set up

```sh
bun install --frozen-lockfile
bun run hooks    # keeps secrets out of your commits
bun run sample && bun run content
bun run dev      # http://localhost:3000
```

## Before you open a pull request

```sh
bun run format
bun run ci       # every check and the build, which must report nothing
```

## What to change where

- **Code** lives in `src/` and `scripts/`. Follow the existing style, keep functions short and
  reuse what is already there before adding a helper.
- **Lessons** are not in this repository. They live in a database and are edited in Studio, see
  [`docs/studio.md`](docs/studio.md). To fix one, open an issue or ask to become an editor.
  `bun run sample` gives you made-up lessons to work with. A new kind of block belongs in
  `scripts/content/sample.ts` as well, so the tests meet it.
- **Interface text** is in `src/lib/messages.ts`. Every key needs a Vietnamese and an English
  string.

## Content and licensing

The code is MIT licensed. The guide's text, algorithms and pictures belong to Roux Method VN and
the authors of the original site, so do not add material you do not have the right to share. See
[`NOTICE`](NOTICE).

## Comments

Comment only to explain why, never what or how. A function comment starts with a verb, and a
comment on a type, property or constant is a noun phrase. Do not use a colon or a semicolon in a
comment, and keep it to two lines.

## Commits

Use one short imperative line with no body, for example `Fix tap targets on narrow screens`.
Keep unrelated changes in separate commits.

## Reporting problems

Use the link at the end of a lesson, which fills in the address. For a wrong cube, open the cube's name first,
so that the address leads to it. A security problem goes to [`SECURITY.md`](SECURITY.md).
