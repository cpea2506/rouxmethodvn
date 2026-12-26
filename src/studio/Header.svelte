<script lang="ts">
    import Brand from "../lib/Brand.svelte";
    import Icon from "../lib/Icon.svelte";
    import Preferences from "../lib/Preferences.svelte";
    import { href } from "../lib/router.svelte.ts";
    import State from "./State.svelte";
    import type { PageLink } from "./lessons.ts";
    import { say, type StudioKey } from "./messages.ts";

    interface Props {
        site: string;
        link: PageLink | undefined;
        /** Where the page is on the site. */
        address: string;
        status: StudioKey | undefined;
        isPublisher: boolean;
        isTreeOpen: boolean;
        /** Whether the lesson must not be sent now, as while it is being saved. */
        isLocked: boolean;
        isDirty: boolean;
        canPublish: boolean;
        onsave: () => void;
        onreview: () => void;
    }

    let {
        site,
        link,
        address,
        status,
        isPublisher,
        isTreeOpen = $bindable(),
        isLocked,
        isDirty,
        canPublish,
        onsave,
        onreview,
    }: Props = $props();

    let treeButton = $state<HTMLButtonElement>();

    /** Puts the focus back on the button after the list it opened is gone. */
    export const focusTree = (): void => treeButton?.focus();
</script>

<header>
    <button
        type="button"
        class="icon-button tree-button"
        bind:this={treeButton}
        aria-expanded={isTreeOpen}
        aria-label={say("lessons")}
        data-tip={say("lessons")}
        onclick={() => (isTreeOpen = !isTreeOpen)}
    >
        <Icon name={isTreeOpen ? "close" : "menu"} />
    </button>
    <Brand href={site}>
        <span class="name">
            Roux <span class="long">Method</span> <span class="muted">Studio</span>
        </span>
    </Brand>

    <div class="actions">
        <span class="status" role="status">
            {#if status}<State {status} />{/if}
        </span>
        {#if isDirty || (link && link.draft !== link.published)}
            <button type="button" class={["chip", { spare: isPublisher }]} disabled={isLocked} onclick={onreview}>
                {say("preview")}
            </button>
        {:else}
            <a
                class={["chip", { spare: isPublisher }]}
                href={site + href(address)}
                target="_blank"
                style:visibility={link?.published ? undefined : "hidden"}
            >
                {say("openPage")}
            </a>
        {/if}
        <Preferences />
        <button
            type="button"
            class={["button", { ghost: isPublisher }]}
            disabled={!isDirty || isLocked}
            data-tip="Ctrl + S"
            onclick={onsave}
        >
            {say("save")}
        </button>
        {#if isPublisher}
            <button type="button" class="button" disabled={!canPublish || isLocked} onclick={onreview}>
                {say("publish")}
            </button>
        {/if}
    </div>
</header>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    .tree-button {
        display: none;

        @include below($tree) {
            display: inline-grid;
        }
    }

    header {
        position: sticky;
        top: 0;
        z-index: 30;
        display: flex;
        gap: 12px;
        align-items: center;
        height: var(--topbar);
        padding: 0 20px;

        @include material(var(--bg), 72%, 20px);
    }

    .actions {
        display: flex;
        gap: 12px;
        align-items: center;
        margin-left: auto;

        .button {
            min-height: 36px;

            @include touch {
                min-height: 44px;
            }
        }
    }

    // Quieter than the buttons that change something.
    .chip {
        @include chip;
        display: inline-flex;
        align-items: center;
        border-color: transparent;
        text-decoration: none;
        white-space: nowrap;
    }

    // The name gives way in two steps, so the buttons always fit beside it.
    @include below(840px) {
        .long {
            display: none;
        }
    }

    @include below(780px) {
        .name {
            display: none;
        }
    }

    @include narrow {
        // Publishing opens the same preview, and the name leads to the site.
        .spare {
            display: none;
        }

        header {
            gap: 6px;
            padding: 0 8px;
        }

        .actions {
            gap: 6px;
        }

        .actions .button {
            padding-inline: 12px;
        }
    }

    // Saving and publishing matter more here, and the preview still has the switch.
    @include below(430px) {
        .actions :global(.sound) {
            display: none;
        }
    }

    @include below(360px) {
        .actions :global(.theme) {
            display: none;
        }
    }
</style>
