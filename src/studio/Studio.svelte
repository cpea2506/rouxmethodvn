<script lang="ts">
    import { NodeSelection, TextSelection } from "prosemirror-state";
    import { onMount, tick, untrack } from "svelte";
    import { scrollY } from "svelte/reactivity/window";
    import Icon from "../lib/Icon.svelte";
    import { i18n, setLocale } from "../lib/i18n.svelte.ts";
    import Tooltip from "../lib/Tooltip.svelte";
    import { Swipe } from "../lib/swipe.svelte.ts";
    import { navigate, route, startRouter } from "../lib/router.svelte.ts";
    import type { Localized } from "../lib/types.ts";
    import BlockHandle from "./BlockHandle.svelte";
    import ConfirmDialog from "./ConfirmDialog.svelte";
    import EmbedMenu from "./EmbedMenu.svelte";
    import Header from "./Header.svelte";
    import LessonTree from "./LessonTree.svelte";
    import Notice from "./Notice.svelte";
    import Panel from "./Panel.svelte";
    import PeopleDialog from "./PeopleDialog.svelte";
    import ReviewDialog from "./ReviewDialog.svelte";
    import SettingForm from "./SettingForm.svelte";
    import SettingReview from "./SettingReview.svelte";
    import Toolbar from "./Toolbar.svelte";
    import { insertAfter } from "./commands.ts";
    import { newCube } from "./draft.ts";
    import { store } from "./lessons.ts";
    import { addEmbed, addPictures, type Target } from "./media.ts";
    import { say } from "./messages.ts";
    import { focusAlg } from "./panel.svelte.ts";
    import { nextUntranslated, stepBack, stepForward } from "./plugins.ts";
    import { nodes } from "./schema.ts";
    import { Session } from "./session.svelte.ts";

    const session = new Session();
    const { editor, form } = session;

    let isTreeOpen = $state(false);
    let isPanelOpen = $state(false);
    let header = $state<Header>();
    let sheet = $state<HTMLElement>();
    let grip = $state<HTMLElement>();
    let details = $state<HTMLButtonElement>();
    let page = $state<HTMLElement>();
    let files = $state<HTMLInputElement>();
    let reviewDialog = $state<ReviewDialog>();
    let settingReview = $state<SettingReview>();
    let peopleDialog = $state<PeopleDialog>();
    let confirmDialog = $state<ConfirmDialog>();
    /** The page the address last asked for. */
    let requested = $state("");
    /** Where the next chosen picture goes. */
    let pictureTarget: Target = {};

    const isScrolled = $derived((scrollY.current ?? 0) > 0);
    const accent = $derived(session.accentOf(editor.path));

    const treeSwipe = new Swipe("x", -1, () => closeTree());
    const panelSwipe = new Swipe("y", 1, () => closePanel());

    /** The list and the panel only move on a small screen, where one is a drawer and one a sheet. */
    function catchTree(event: PointerEvent): void {
        if (isTreeOpen && event.pointerType !== "mouse") {
            treeSwipe.start(event);
        }
    }

    /** Only the top of the sheet is held, since the rest of it scrolls. */
    function catchPanel(event: PointerEvent): void {
        const { target } = event;

        if (target instanceof Element && grip?.contains(target) && !target.closest("button")) {
            panelSwipe.start(event);
        }
    }

    async function load(path: string): Promise<true> {
        await session.load(path);
        isTreeOpen = false;
        isPanelOpen = false;
        scrollTo(0, 0);

        return true;
    }

    /** Opens a page the menu has just changed, as part of work that is already running. */
    function follow(path: string): Promise<true> {
        requested = path;
        navigate(path);

        return load(path);
    }

    /** Opens the page of the address, which goes back to the one on screen when that fails. */
    async function open(path: string): Promise<void> {
        requested = path;

        const isOpen = await session.run(() => load(path));

        if (!isOpen && session.path) {
            navigate(session.path);
        }
    }

    /** Asks before unsaved changes are lost, and tells whether to go on. */
    const mayLeave = async (): Promise<boolean> =>
        !session.isDirty ||
        Boolean(
            await confirmDialog?.ask({
                title: say("leaveTitle"),
                text: say("confirmLeave"),
                yes: say("discard"),
                no: say("stay"),
            }),
        );

    /** Shows the page as readers will see it, after saving what is on screen. */
    async function review(): Promise<void> {
        // Saving turns the button off for a moment, which takes the focus from it.
        const opener = document.activeElement;

        await session.save();

        const { lesson, link } = session;

        if (!link || session.isDirty) {
            return;
        }

        await (lesson ? reviewDialog?.show(lesson, opener) : settingReview?.show(link, opener));
    }

    async function showPeople(): Promise<void> {
        if (await session.loadPeople()) {
            peopleDialog?.show();
        }
    }

    const create = async (title: Localized<string>, parent: string): Promise<boolean> =>
        (await mayLeave()) && session.create(title, parent, follow);

    async function removeLesson(): Promise<void> {
        const isSure = await confirmDialog?.ask({
            title: say("removeTitle", { title: editor.title[i18n.locale] }),
            text: say("confirmRemove"),
            yes: say("removeNow"),
            no: say("cancel"),
        });

        if (isSure) {
            await session.remove(follow);
        }
    }

    $effect(() => session.awaitRelease());

    function addCube(at?: number): void {
        editor.run(insertAfter(nodes.cube.create(newCube(editor.newCubeId(), editor.cubeBefore(at))), at), false);
        requestAnimationFrame(() => focusAlg());
    }

    function choosePicture(target: Target = {}): void {
        pictureTarget = target;
        files?.click();
    }

    async function translate(): Promise<void> {
        setLocale("en");
        // The text changes its language first, which moves every place in it.
        await tick();

        const { pos } = nextUntranslated(editor.state);

        if (pos !== undefined) {
            jump(pos, "center");
        }
    }

    /** Puts the cursor in a block and brings it into view. */
    function jump(pos: number, block: ScrollLogicalPosition): void {
        const { view } = editor;

        if (!view) {
            return;
        }

        const { doc } = view.state;

        const place = doc.nodeAt(pos)?.isAtom
            ? NodeSelection.create(doc, pos)
            : TextSelection.near(doc.resolve(pos + 1));

        view.dispatch(view.state.tr.setSelection(place));
        view.focus();
        const dom = view.nodeDOM(pos);

        if (dom instanceof HTMLElement) {
            dom.scrollIntoView({ block });
        }
    }

    // The address holds the lesson, so the back button and a page reload work as elsewhere.
    $effect(() => {
        const { pages, lessons, isBusy } = session;
        const known = [...pages, ...lessons].find((each) => each.path === route.path) ?? lessons[0];

        if (isBusy || !known || known.path === requested) {
            return;
        }

        untrack(() => {
            // The page on screen, which the address returns to when another one does not open.
            if (known.path === session.path) {
                return void (requested = known.path);
            }

            if (!session.isDirty) {
                return void open(known.path);
            }

            // The address stays with the page on screen while the question is open.
            navigate(requested);

            void mayLeave().then((isSure) => {
                if (isSure) {
                    requested = known.path;
                    navigate(known.path);
                    void open(known.path);
                }
            });
        });
    });

    $effect(() => {
        const { locale } = i18n;

        document.documentElement.lang = locale;
        untrack(() => editor.switchTo(locale));
    });

    $effect(() => {
        const title = form.path ? say(`page-${form.path}`) : editor.title[i18n.locale] || editor.title.vi;

        document.title = title ? `${title} · Roux Method Studio` : "Roux Method Studio";
    });

    // A cube or a picture is changed in the panel, which a small screen keeps closed.
    $effect(() => {
        const type = editor.current?.node.type;

        if (type?.isAtom) {
            isPanelOpen = true;
        }
    });

    /** Fields whose text is not part of the lesson yet, so the browser undoes the typing in them. */
    const LOOSE = 'dialog, [popover], .panel [aria-invalid="true"]';

    /** Undoes the last change of the page wherever the cursor is, such as in the cube panel. */
    async function travel(event: KeyboardEvent, isForward: boolean): Promise<void> {
        if (event.target instanceof Element && event.target.closest(LOOSE)) {
            return;
        }

        event.preventDefault();

        if (form.path) {
            return form.step(isForward);
        }

        editor.run(isForward ? stepForward : stepBack, false);

        // Undoing a new cube takes its panel away, and typing has to go on somewhere.
        await tick();

        if (document.activeElement === document.body) {
            editor.view?.focus();
        }
    }

    /** Lets Tab pass the cards by, whose buttons would keep it from the panel in a long lesson. */
    function skipCards(): void {
        const cards = [...(page?.querySelectorAll<HTMLElement>(".cell > .card") ?? [])].filter(
            (card) => !card.contains(document.activeElement),
        );

        cards.forEach((card) => (card.inert = true));
        // The focus moves right after this event.
        setTimeout(() => cards.forEach((card) => (card.inert = false)));
    }

    function closeTree(): void {
        isTreeOpen = false;
        header?.focusTree();
    }

    function closePanel(): void {
        // The text keeps the focus it has, while focusing it anew would bring up a keyboard.
        const hadFocus = sheet?.contains(document.activeElement);

        isPanelOpen = false;

        if (hadFocus) {
            details?.focus();
        }
    }

    /** Closes what lies on top, unless that is a menu or a dialog, which closes by itself. */
    function closeTop(): void {
        if (document.querySelector("dialog[open], .menu:popover-open")) {
            return;
        }

        if (session.alert) {
            session.alert = undefined;
        } else if (isTreeOpen) {
            closeTree();
        } else if (isPanelOpen && grip?.offsetParent) {
            closePanel();
        }
    }

    function onKeydown(event: KeyboardEvent): void {
        if (event.key === "Tab" && !event.defaultPrevented) {
            return skipCards();
        }

        if (event.key === "Escape") {
            return closeTop();
        }

        const isShortcut = (event.ctrlKey || event.metaKey) && !event.altKey;

        // The text itself has already answered the ones it handles.
        if (!isShortcut || event.defaultPrevented) {
            return;
        }

        const key = event.key.toLowerCase();

        if (key === "s") {
            event.preventDefault();
            void session.save();
        } else if (key === "z" || key === "y") {
            void travel(event, key === "y" || event.shiftKey);
        }
    }

    function onLeave(event: BeforeUnloadEvent): void {
        if (session.isDirty) {
            event.preventDefault();
        }
    }

    onMount(() => {
        void session.start();

        const stopRouter = startRouter();

        addEventListener("keydown", onKeydown);
        addEventListener("beforeunload", onLeave);

        return () => {
            stopRouter();
            removeEventListener("keydown", onKeydown);
            removeEventListener("beforeunload", onLeave);
        };
    });
</script>

{#snippet embedMenu(close: () => void, at?: number)}
    <EmbedMenu {close} onadd={(address) => addEmbed(editor, address, { at })} />
{/snippet}

<Header
    bind:this={header}
    bind:isTreeOpen
    site={session.site}
    link={session.link}
    address={form.path === "home" || form.path === "site" ? "" : session.path}
    status={session.status}
    isPublisher={session.isPublisher}
    isLocked={session.isStale || session.isBusy}
    isDirty={session.isDirty || session.isSaving}
    canPublish={session.isDirty || session.isDraft || session.canRetry}
    onsave={() => session.save()}
    onreview={review}
/>

<div class={["shell", { plain: form.path }]} style:--accent={accent}>
    <aside
        class={["tree", { open: isTreeOpen, dragging: treeSwipe.isDragging }]}
        style:transform={treeSwipe.transform}
        onpointerdown={catchTree}
        onpointermove={(event) => treeSwipe.move(event)}
        onpointerup={(event) => treeSwipe.end(event)}
        onpointercancel={(event) => treeSwipe.end(event)}
    >
        <LessonTree
            pages={session.pages}
            lessons={session.lessons}
            accentOf={session.accentOf}
            problem={session.alertText}
            onask={() => (session.alert = undefined)}
            path={session.path}
            canReorder={session.isPublisher}
            onreorder={(paths) => session.reorder(paths)}
            oncreate={create}
            onpeople={session.isPublisher ? showPeople : undefined}
        />
    </aside>

    <button class={["scrim", { open: isTreeOpen }]} type="button" aria-label={say("dismiss")} onclick={closeTree}
    ></button>

    <main>
        <SettingForm editor={form} lessons={session.lessons} />
        <!-- The lesson stays behind a form, because its editor needs its place. -->
        <div class={["tools", { scrolled: isScrolled }]}>
            <Toolbar
                {editor}
                lessons={session.lessons}
                oncube={() => addCube()}
                onpicture={() => choosePicture()}
                {embedMenu}
            />
        </div>

        <!-- Hidden and not left out before the first lesson, because the text editor needs its place. -->
        <div class={["page", { waiting: !editor.path }]} bind:this={page}>
            <textarea
                class="title"
                rows="1"
                aria-label={say("heading")}
                placeholder={editor.title[i18n.locale]}
                bind:value={
                    () => editor.banner[i18n.locale],
                    (text) => editor.setName("banner", i18n.locale, text.replace(/\s*\n\s*/g, " "))
                }></textarea>
            <div
                class="document"
                role="none"
                {@attach (target) =>
                    untrack(() => editor.mount(target, { onfiles: (all, at) => addPictures(session, all, { at }) }))}
            ></div>
            {#if page && editor.path}
                <BlockHandle {editor} {page} oncube={addCube} onpicture={(at) => choosePicture({ at })} {embedMenu} />
            {/if}
        </div>
        {#if !session.path}<p class="loading">{say("loading")}</p>{/if}
    </main>

    <aside
        bind:this={sheet}
        class={["panel", { open: isPanelOpen, dragging: panelSwipe.isDragging }]}
        style:transform={panelSwipe.transform}
        onpointerdown={catchPanel}
        onpointermove={(event) => panelSwipe.move(event)}
        onpointerup={(event) => panelSwipe.end(event)}
        onpointercancel={(event) => panelSwipe.end(event)}
    >
        <div class="grip" bind:this={grip}>
            <button
                type="button"
                class="icon-button"
                aria-label={say("dismiss")}
                data-tip={say("dismiss")}
                onclick={closePanel}
            >
                <Icon name="close" />
            </button>
        </div>
        {#if editor.path}
            <Panel
                {editor}
                isFixed={session.lesson?.isFixed ?? true}
                canRemove={session.isPublisher}
                onreplace={(at) => choosePicture({ at, isReplacing: true })}
                onremove={removeLesson}
                ontranslate={translate}
                onembed={(address, at) => addEmbed(editor, address, { at, isReplacing: true })}
                onjump={(pos) => {
                    isPanelOpen = false;
                    jump(pos, "start");
                }}
            />
        {/if}
    </aside>
</div>

<button
    type="button"
    class={["chip details", { spare: form.path }]}
    bind:this={details}
    onclick={() => (isPanelOpen = true)}
>
    {say("details")}
</button>

<input
    type="file"
    accept="image/png,image/jpeg,image/gif,image/webp"
    hidden
    bind:this={files}
    onchange={(event) => {
        const { currentTarget: input } = event;

        addPictures(session, [...(input.files ?? [])], pictureTarget);
        input.value = "";
    }}
/>

<ReviewDialog
    bind:this={reviewDialog}
    canPublish={session.isPublisher}
    {accent}
    onopen={(path, version) => session.run(() => store.open(path, version))}
    onpublish={(path, version) => session.publish(path, version)}
/>
<SettingReview
    bind:this={settingReview}
    canPublish={session.isPublisher}
    accentOf={session.accentOf}
    titleOf={session.titleOf}
    onopen={(path, version) => session.run(() => store.openSetting(path, version))}
    onpublish={(path, version) => session.publish(path, version)}
/>
<PeopleDialog
    bind:this={peopleDialog}
    people={session.people}
    problem={session.alertText}
    onrole={(email, role) => session.setRole(email, role)}
/>
<ConfirmDialog bind:this={confirmDialog} />

<Tooltip />
<Notice
    alert={session.alert}
    isStale={session.isStale}
    ondismiss={() => (session.alert = undefined)}
    onoverwrite={() => session.save(true)}
    onreload={() => session.run(() => load(session.path))}
/>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    .scrim,
    .grip,
    .details {
        display: none;
    }

    .shell {
        display: grid;
        // The panel only widens with room to spare, so the toolbar keeps its one row.
        grid-template-columns: 230px minmax(0, 1fr) clamp(350px, 100vw - 930px, 400px);
    }

    // A form needs neither the tools for text nor the panel, and gets their room.
    .plain {
        grid-template-columns: 230px minmax(0, 1fr);

        .tools,
        .page,
        .panel {
            display: none;
        }
    }

    aside {
        position: sticky;
        top: var(--topbar);
        height: calc(100dvh - var(--topbar));
        padding: 20px 16px 48px;
        overflow: auto;
        overscroll-behavior: contain;
    }

    .tree {
        display: flex;
        flex-direction: column;
        padding-block: 0;
        overflow: hidden;
        border-right: 1px solid var(--line);
    }

    .panel {
        padding: 20px 20px 24px;
        border-left: 1px solid var(--line);
    }

    main {
        min-width: 0;
        padding-bottom: 40vh;
    }

    .tools {
        position: sticky;
        top: var(--topbar);
        z-index: 20;
        padding: 8px 16px;
        border-bottom: 1px solid transparent;
        transition: border-color 0.2s;

        @include material(var(--bg), 72%, 20px);

        // The hairline waits until the text slides under the bar, as on the site.
        &.scrolled {
            border-bottom-color: var(--line);
        }
    }

    .page {
        position: relative;
        max-width: 900px;
        margin: 0 auto;
        padding: 36px 24px 0 64px;

        &.waiting {
            visibility: hidden;
            height: 0;
        }
    }

    // The large heading of the reading page, as a field.
    .title {
        display: block;
        width: 100%;
        // Room for the tails and the stacked accents that the tight lines would cut off.
        margin: -0.15em 0 calc(40px - 0.15em);
        padding: 0.15em 0;
        border: 0;
        background: none;
        color: var(--ink);
        font: 600 clamp(2rem, 4.2vw, 2.9rem) / 1.1 var(--font-text);
        letter-spacing: -0.03em;
        max-width: 48rem;
        text-wrap: balance;
        field-sizing: content;
        overflow: hidden;
        resize: none;

        &::placeholder {
            color: var(--ink);
            opacity: 0.45;
        }
    }

    .loading {
        padding: 36px 64px;
        color: var(--muted);
    }

    .chip {
        @include chip;
    }

    @include below($tree) {
        .shell {
            grid-template-columns: minmax(0, 1fr) 350px;
        }

        .plain {
            grid-template-columns: minmax(0, 1fr);
        }

        .tree {
            z-index: 25;

            @include drawer;
        }

        .scrim {
            z-index: 24;

            @include scrim;
        }
    }

    // The panel rises from the bottom here, so the text keeps the whole width.
    @include below($panel) {
        .shell {
            grid-template-columns: minmax(0, 1fr);
        }

        // Holds the sheet, with a bar in the middle that tells it can be pulled down.
        .grip {
            position: sticky;
            top: 0;
            z-index: 3;
            display: flex;
            justify-content: flex-end;
            margin: 0 -20px;
            padding: 4px 8px;
            background: var(--surface);
            touch-action: none;
            user-select: none;

            &::before {
                content: "";
                position: absolute;
                top: 8px;
                left: calc(50% - 18px);
                width: 36px;
                height: 5px;
                border-radius: 3px;
                background: var(--line-strong);
            }
        }

        .panel {
            position: fixed;
            inset: auto 0 0;
            z-index: 40;
            height: auto;
            max-height: 80dvh;
            padding-top: 0;
            border: 0;
            border-radius: var(--radius-lg) var(--radius-lg) 0 0;
            background: var(--surface);
            box-shadow: 0 -8px 40px #{"rgb(0 0 0 / 0.2)"};
            transform: translateY(100%);
            @include sliding;
        }

        .details {
            position: fixed;
            right: 16px;
            bottom: 16px;
            z-index: 15;
            display: block;
            padding-inline: 18px;
            border-radius: 999px;
            box-shadow: 0 4px 16px #{"rgb(0 0 0 / 0.14)"};
            @include material(var(--surface), 82%, 24px);

            &.spare {
                display: none;
            }
        }

        .page {
            padding: 28px 16px 0 60px;
        }
    }

    @include narrow {
        .tools {
            padding: 6px 10px;
        }
    }
</style>
