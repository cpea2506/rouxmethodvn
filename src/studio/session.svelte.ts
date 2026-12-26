import { isSettingName } from "../lib/content/settings.ts";
import { i18n } from "../lib/i18n.svelte.ts";
import { sectionColor, sectionOf } from "../lib/sections.ts";
import type { Localized } from "../lib/types.ts";
import { LessonEditor } from "./editor.svelte.ts";
import { alertOf, isUnsettling, textOf, type Alert } from "./failures.ts";
import {
    StudioError,
    parentOf,
    store,
    type LessonLink,
    type Me,
    type Person,
    type Role,
    type SettingLink,
} from "./lessons.ts";
import type { StudioKey } from "./messages.ts";
import { Release } from "./release.svelte.ts";
import { SettingEditor } from "./setting.svelte.ts";

/** What is open in Studio, and the work with the server around it, one piece at a time. */
export class Session {
    readonly editor = new LessonEditor();
    /** Has a page only while one beside the lessons is open. */
    readonly form = new SettingEditor();
    readonly release = new Release();

    me = $state.raw<Me>();
    lessons = $state.raw<LessonLink[]>([]);
    pages = $state.raw<SettingLink[]>([]);
    people = $state.raw<Person[]>([]);
    alert = $state<Alert>();
    isBusy = $state(false);
    isSaving = $state(false);
    /** Set when somebody else changed the same place of the lesson. */
    isStale = $state(false);
    /** Set when a published lesson did not reach the site, so publishing it again makes sense. */
    canRetry = $state(false);

    readonly path = $derived(this.form.path ?? this.editor.path);
    readonly isDirty = $derived(this.form.path ? this.form.isDirty : this.editor.isDirty);
    readonly lesson = $derived(this.lessons.find((each) => each.path === this.path));
    readonly link = $derived(this.lesson ?? this.pages.find((each) => each.path === this.path));
    readonly site = $derived(this.me?.site ?? "/");
    readonly isPublisher = $derived(this.me?.role === "publisher");
    readonly isDraft = $derived(Boolean(this.link && this.link.draft !== this.link.published));
    readonly isOnline = $derived(Boolean(this.link && this.release.has(this.link)));
    /** The alert as one line, for a dialog that lies over it. */
    readonly alertText = $derived(this.alert ? textOf(this.alert) : "");

    readonly status = $derived.by((): StudioKey | undefined => {
        if (this.isSaving) {
            return "saving";
        }

        if (!this.path) {
            return undefined;
        }

        if (this.isDirty) {
            return "unsaved";
        }

        if (this.isDraft) {
            return this.isPublisher ? "draft" : "waiting";
        }

        if (!this.release.isKnown) {
            return undefined;
        }

        return this.isOnline ? "online" : "goingOnline";
    });

    /** Reads the colour of the open lesson from the editor, where a new one shows before it is saved. */
    readonly titleOf = (path: string): string =>
        this.lessons.find((each) => each.path === path)?.title[i18n.locale] ?? path;

    readonly accentOf = (path: string): string => {
        const root = sectionOf(path);
        const saved = this.lessons.find((each) => each.path === root)?.color;

        return sectionColor(root === this.editor.path ? this.editor.color : saved);
    };

    async run<T>(work: () => Promise<T>): Promise<T | undefined> {
        if (this.isBusy) {
            return undefined;
        }

        this.isBusy = true;
        this.alert = undefined;

        try {
            return await work();
        } catch (error) {
            if (!(error instanceof StudioError)) {
                throw error;
            }

            await this.settle(error);

            return undefined;
        } finally {
            this.isBusy = false;
            this.isSaving = false;
        }
    }

    /** Waits for the work under way, telling whether the same page is still open after it. */
    async isFree(): Promise<boolean> {
        const old = this.path;

        while (this.isBusy) {
            await new Promise((done) => setTimeout(done, 50));
        }

        return old === this.path;
    }

    start(): Promise<void> {
        return this.run(async () => {
            [this.me] = await Promise.all([store.me(), this.refresh()]);
        });
    }

    /** Opens a page, as part of work that is already running. */
    async load(path: string): Promise<true> {
        if (isSettingName(path)) {
            const [setting] = await Promise.all([store.openSetting(path), this.refresh()]);

            this.form.open(setting);
        } else {
            const [lesson] = await Promise.all([store.open(path), this.refresh()]);

            this.form.close();
            this.editor.open(lesson, i18n.locale);
        }

        this.isStale = false;
        this.canRetry = false;

        return true;
    }

    async save(isForced = false): Promise<void> {
        if (!(await this.isFree()) || !this.isDirty || (this.isStale && !isForced)) {
            return;
        }

        const { form, editor } = this;

        await this.run(async () => {
            this.isSaving = true;

            if (form.path) {
                const saved = form.sending();

                saved(await store.saveSetting(form.setting(form.path), isForced));
            } else {
                const saved = editor.sending();

                saved(await store.save(editor.lesson(), isForced));
            }

            this.isStale = false;
            await this.refresh();
        });
    }

    publish(path: string, version: string): Promise<void> {
        return this.run(async () => {
            if (isSettingName(path)) {
                this.pages = await store.publishSetting(path, version);
            } else {
                this.lessons = await store.publish(path, version);
            }

            this.canRetry = false;
        });
    }

    /** Asks the site for the published copy of the open page until it shows there. */
    awaitRelease(): (() => void) | undefined {
        if (!this.me || !this.link || this.isDraft || this.isOnline) {
            return undefined;
        }

        return this.release.watch(this.site, () => {
            this.canRetry = true;

            if (this.isPublisher) {
                this.alert = { key: "failedRelease" };
            }
        });
    }

    reorder(paths: string[]): Promise<void> {
        return this.run(async () => {
            const old = this.lessons;

            // The new order shows at once, since writing it takes a moment.
            this.lessons = paths.flatMap((path) => old.filter((each) => each.path === path));

            try {
                this.lessons = await store.reorder(paths);
            } catch (error) {
                this.lessons = old;
                throw error;
            }
        });
    }

    /** Makes a lesson, and opens it in the same go so no other one opens between. */
    async create(
        title: Localized<string>,
        parent: string,
        follow: (path: string) => Promise<unknown>,
    ): Promise<boolean> {
        let isMade = false;

        await this.run(async () => {
            const made = await store.create(title, parent);

            isMade = true;
            await follow(made.path);
        });

        return isMade;
    }

    /** Removes the open lesson, and opens the one above it. */
    async remove(follow: (path: string) => Promise<unknown>): Promise<void> {
        const { path, version } = this.editor;

        await this.run(async () => {
            this.lessons = await store.remove(path, version);
            await follow(parentOf(path) || (this.lessons[0]?.path ?? ""));
        });
    }

    async loadPeople(): Promise<boolean> {
        const people = await this.run(async () => (this.people = await store.people()));

        return Boolean(people);
    }

    async setRole(email: string, role: Role): Promise<boolean> {
        const people = await this.run(async () => {
            this.people = await store.setRole(email, role);

            // Publishers can take the role from themselves, which hides what only they may do.
            if (email === this.me?.email) {
                this.me = await store.me();
            }

            return this.people;
        });

        return Boolean(people);
    }

    private async refresh(): Promise<void> {
        [this.pages, this.lessons] = await Promise.all([store.settings(), store.menu()]);
    }

    private async settle(error: StudioError): Promise<void> {
        const { failure } = error;

        if (failure === "changed") {
            this.isStale = true;

            return;
        }

        this.alert = alertOf(error);

        if (failure === "build") {
            this.canRetry = true;
        }

        // The alert already tells what is wrong, which a menu that does not load either adds nothing to.
        if (isUnsettling(failure)) {
            await this.refresh().catch(() => undefined);
        }
    }
}
