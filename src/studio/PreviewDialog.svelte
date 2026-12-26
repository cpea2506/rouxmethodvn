<script lang="ts">
    import type { Snippet } from "svelte";
    import Icon from "../lib/Icon.svelte";
    import Preferences from "../lib/Preferences.svelte";
    import { say } from "./messages.ts";

    interface Props {
        /** Who saved the copy that is shown. */
        author: string | undefined;
        canPublish: boolean;
        onpublish: () => void;
        /** Called once the dialog has faded out, for what it showed to be dropped. */
        onclosed: () => void;
        body?: HTMLElement;
        /** Buttons for what changed since the copy on the site. */
        tools?: Snippet;
        children: Snippet;
    }

    let { author, canPublish, onpublish, onclosed, body = $bindable(), tools, children }: Props = $props();

    const id = $props.id();

    let dialog = $state<HTMLDialogElement>();
    let opener: Element | null = null;

    export function show(from: Element | null): void {
        opener = from;
        dialog?.showModal();
    }

    async function clear(): Promise<void> {
        if (opener instanceof HTMLElement) {
            opener.focus();
        }

        await Promise.allSettled(dialog?.getAnimations().map(({ finished }) => finished) ?? []);

        if (!dialog?.open) {
            onclosed();
        }
    }

    function publish(): void {
        dialog?.close();
        onpublish();
    }

    /** Keeps a link to another page from taking the preview away. */
    function stay(event: MouseEvent): void {
        const anchor = event.target instanceof Element && event.target.closest("a");

        if (anchor && !anchor.target) {
            event.preventDefault();
        }
    }
</script>

<dialog bind:this={dialog} aria-labelledby={id} onclose={clear}>
    <header>
        <button
            type="button"
            class="icon-button"
            aria-label={say("dismiss")}
            data-tip={say("dismiss")}
            onclick={() => dialog?.close()}
        >
            <Icon name="close" />
        </button>
        <h2 {id}>{say("preview")}</h2>
        <span class="author" data-tip={say("savedBy", { name: author ?? "" })}>
            <Icon name="people" size={16} />{author}
        </span>
        {#if tools}<div class="tools">{@render tools()}</div>{/if}
        <div class="actions">
            <Preferences />
            {#if canPublish}
                <button type="button" class="button" onclick={publish}>{say("publish")}</button>
            {/if}
        </div>
    </header>
    <div class="body" role="none" bind:this={body} onclick={stay}>{@render children()}</div>
</dialog>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    // Nearly as large as the window, so the lesson is laid out as on the site.
    dialog {
        width: min(1240px, calc(100vw - 32px));
        max-width: none;
        height: calc(100dvh - 32px);
        max-height: none;
        padding: 0;
        overflow: hidden;

        @include floating-dialog;

        &[open] {
            display: flex;
            flex-direction: column;
        }
    }

    header {
        display: flex;
        flex: none;
        gap: 12px;
        align-items: center;
        padding: 8px 12px;
        border-bottom: 1px solid var(--line);
    }

    h2 {
        margin: 0;
        font-size: var(--size-lead);
        font-weight: 600;
    }

    .author {
        display: flex;
        gap: 6px;
        align-items: center;
        min-width: 0;
        color: var(--muted);
        font-size: var(--size-small);
        overflow: hidden;
        white-space: nowrap;
    }

    .tools {
        display: flex;
        gap: 4px;
        margin-left: auto;

        :global(.active) {
            background: var(--ink);
            color: var(--bg);
        }

        + .actions {
            margin-left: 0;
        }
    }

    .actions {
        display: flex;
        gap: 8px;
        align-items: center;
        margin-left: auto;

        .button {
            min-height: 36px;

            @include touch {
                min-height: 44px;
            }
        }
    }

    .body {
        flex: 1;
        min-height: 0;
        padding: 40px 32px 80px;
        background: var(--bg);
        overflow: auto;
        overscroll-behavior: contain;
    }

    // Marks change no size, so the lesson keeps the lines it has on the site.
    .body :global(:is(ins, del)) {
        border-radius: 3px;
        text-decoration: none;
        box-decoration-break: clone;
    }

    .body :global(ins) {
        background: color-mix(in srgb, var(--ok) 22%, transparent);
    }

    .body :global(del) {
        background: color-mix(in srgb, var(--bad) 16%, transparent);
        text-decoration: line-through;
    }

    .body :global(:is(.added, .removed)) {
        outline: 3px solid var(--ok);
        outline-offset: 4px;
        border-radius: var(--radius);
    }

    .body :global(.removed) {
        outline-color: var(--bad);
        opacity: 0.6;
    }

    @include narrow {
        dialog {
            inset: 0;
            width: 100vw;
            height: 100dvh;
            margin: 0;
            border: 0;
            border-radius: 0;
        }

        header {
            flex-wrap: wrap;
            gap: 6px 8px;
            padding: 6px 8px;
        }

        // Takes a row of its own below the marks, with the main button in its usual corner.
        .tools + .actions {
            width: 100%;

            .button {
                margin-left: auto;
            }
        }

        h2 {
            display: none;
        }

        .author {
            display: none;
        }

        .body {
            padding: 28px 16px 60px;
        }
    }
</style>
