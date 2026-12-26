import type { Node } from "prosemirror-model";
import { blockAt, insertAfter, setAttrs } from "./commands.ts";
import type { LessonEditor } from "./editor.svelte.ts";
import { playerOf, secured } from "./embed.ts";
import { alertOf, textOf } from "./failures.ts";
import { StudioError, store } from "./lessons.ts";
import { readyPicture } from "./picture.ts";
import { nodes } from "./schema.ts";
import type { Session } from "./session.svelte.ts";

/** Where a picture, a video or a website goes. */
export interface Target {
    /** Place of the block it follows, or none to follow the cursor. */
    at?: number;
    /** Whether it takes the place of that block. */
    isReplacing?: boolean;
}

const nodeAt = (editor: LessonEditor, at?: number): Node | undefined =>
    at === undefined ? undefined : blockAt(editor.state.doc, at)?.node;

/** Finds a block again after the text around it has changed. */
function placeOf(editor: LessonEditor, node?: Node): number | undefined {
    let found: number | undefined;

    editor.state.doc.descendants((each, pos) => {
        if (each === node) {
            found = pos;
        }
    });

    return found;
}

async function upload(editor: LessonEditor, pictures: File[], { at, isReplacing }: Target): Promise<void> {
    // Typing goes on while a picture is sent, which moves places but leaves the block the same.
    let target = nodeAt(editor, at);

    for (const picture of pictures) {
        const { file } = await store.addPicture(await readyPicture(picture));
        const place = placeOf(editor, target);

        if (isReplacing && place !== undefined) {
            editor.run(setAttrs(place, { file }), false);
        } else {
            editor.run(insertAfter(nodes.image.create({ file }), place), false);
        }

        target = editor.current?.node;
    }
}

/** Adds picture files that were chosen, dropped or pasted, and tells whether there were any. */
export function addPictures(session: Session, files: File[], target: Target = {}): boolean {
    const pictures = files.filter(({ type }) => type.startsWith("image/"));

    if (!pictures.length) {
        return false;
    }

    void session.isFree().then((isSame) => {
        if (isSame) {
            void session.run(() => upload(session.editor, pictures, target));
        }
    });

    return true;
}

/** Puts a video or a website in the lesson, and returns what is wrong if that fails. */
export async function addEmbed(editor: LessonEditor, address: string, { at, isReplacing }: Target): Promise<string> {
    // The lesson may change while the website is asked.
    const node = nodeAt(editor, at);
    const { path } = editor;
    const link = secured(address);

    try {
        const src = playerOf(link) ?? (await store.findWebsite(link));
        const place = placeOf(editor, node);

        if (path !== editor.path) {
            return "";
        }

        if (!isReplacing) {
            editor.run(insertAfter(nodes.embed.create({ src }), place), false);
        } else if (place !== undefined) {
            editor.run(setAttrs(place, { src, openUrl: "" }), false);
        }

        return "";
    } catch (error) {
        if (!(error instanceof StudioError) || error.failure === "changed") {
            throw error;
        }

        return textOf(alertOf(error));
    }
}
