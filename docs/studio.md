# How Studio works

Studio is the editor of the lessons. It opens a lesson as the page readers see, and what is typed there is
the page. The code is in [`src/studio/`](../src/studio), and none of it is part of the public site.

```mermaid
flowchart LR
    page[Page being edited] -->|toLesson| lesson[Lesson]
    lesson -->|save| merge{Changed by others?}
    merge -->|no| draft[New revision, the draft]
    merge -->|yes| join[Join both changes] --> draft
    draft -->|publish| published[Published revision]
    published -->|build| site[Public site]
```

## One look, two uses

The editor draws a cube, a table or a heading with the components of the public site, so a change of their
look reaches both. The author picks from tools, such as a colour or a size, and no lesson can hold a look
that the tools cannot make. The code never names a lesson either. A fact about one lesson is a
setting of that lesson.

| File                                                   | What it does                                   |
| ------------------------------------------------------ | ---------------------------------------------- |
| [`session.svelte.ts`](../src/studio/session.svelte.ts) | What is open, and saving and publishing it     |
| [`schema.ts`](../src/studio/schema.ts)                 | What a lesson may contain, for ProseMirror     |
| [`document.ts`](../src/studio/document.ts)             | Turns a stored lesson into a document and back |
| [`draft.ts`](../src/studio/draft.ts)                   | What the tools do to a cube                    |
| [`shared/merge.ts`](../src/studio/shared/merge.ts)     | Joins what two people changed                  |
| [`server/drafts.ts`](../src/studio/server/drafts.ts)   | Drafts and revisions, the same for every page  |
| [`server/rules.ts`](../src/studio/server/rules.ts)     | What the server refuses to store               |

## Revisions

A save adds a row to `revisions` and changes none. A lesson only points at two of them, the draft and the
published one. Publishing moves the second pointer, so an older version is never lost.

## Two people, one lesson

A save says which revision it started from. If that is still the newest, it is stored. Otherwise the server
has three copies, the one both started from, mine and theirs, and joins them.

1. A value only one of them changed takes that change.
2. Lists, such as the blocks of a lesson, are first matched entry by entry. An entry is known by its id or
   its text, so moving a block and rewriting it elsewhere still fit together.
3. Text both changed in different ways is a clash. Nothing is stored, and the author chooses whose
   to keep.

The new revision is only added while the draft is still the one that was read. If somebody was faster, the
server starts again.

## Who may do what

Cloudflare Access asks for the sign-in before a request arrives. The server still checks its signed pass
each time, so a request that goes around Access gets nothing. Editors save drafts. Publishers also
publish, order and delete, and choose the other publishers.

The server trusts no lesson it is sent. It rebuilds every cube, allows only known kinds of blocks and
addresses, and refuses the rest.

## On your computer

`bun run studio` runs the same server code on `content/studio.sqlite`, with no sign-in. The file starts with
the lessons in `content/published/`, and nothing in it reaches the public site. Publishing there replaces
`content/published/`, and `bun run pull` brings the real lessons back. Delete the file to start again.
