import type { SettingName } from "../lib/content/settings.ts";
import type { SaveResult, Setting } from "./lessons.ts";
import { merged, stable } from "./shared/merge.ts";
import { SETTINGS, tidiedAll } from "./settings.ts";

type Content = Setting["content"];

/** Longest pause within one step of undo, the same as in a lesson. */
const PAUSE = 500;

/** The page beside the lessons that is being edited, such as the home page. */
export class SettingEditor {
    path = $state<SettingName>();
    content = $state.raw<Content>({});
    version = "";

    private saved = $state("");
    private past: Content[] = [];
    private future: Content[] = [];
    private last = { place: "", at: 0 };

    readonly isDirty = $derived(Boolean(this.path) && stable(this.content) !== this.saved);

    open({ path, version, content }: Setting): void {
        this.path = path;
        this.version = version;
        this.content = tidiedAll(SETTINGS[path], content);
        this.saved = stable(this.content);
        this.past = [];
        this.future = [];
        this.last = { place: "", at: 0 };
    }

    close(): void {
        this.path = undefined;
    }

    /** Takes in a change, as one step of undo with others made at the same place right before. */
    change(content: Content, place: string): void {
        const now = Date.now();

        if (place !== this.last.place || now - this.last.at > PAUSE) {
            this.past.push(this.content);
        }

        this.last = { place, at: now };
        this.future = [];
        this.content = content;
    }

    step(isForward: boolean): void {
        const [from, to] = isForward ? [this.future, this.past] : [this.past, this.future];
        const next = from.pop();

        if (next) {
            to.push(this.content);
            this.content = next;
            this.last = { place: "", at: 0 };
        }
    }

    setting(path: SettingName): Setting {
        return { path, version: this.version, content: this.content };
    }

    /** Remembers what was sent as saved, since typing can go on while the server writes it. */
    sending(): (result: SaveResult<Content>) => void {
        const sent = this.content;

        return ({ version, content: kept = sent }) => {
            this.content = this.content === sent ? kept : merged(sent, this.content, kept).value;
            this.saved = stable(kept);
            this.version = version;
        };
    }
}
