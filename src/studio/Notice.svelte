<script lang="ts">
    import Icon from "../lib/Icon.svelte";
    import type { Alert } from "./failures.ts";
    import { say } from "./messages.ts";

    interface Props {
        alert: Alert | undefined;
        /** Whether somebody else changed the same place of the lesson. */
        isStale: boolean;
        ondismiss: () => void;
        onoverwrite: () => void;
        onreload: () => void;
    }

    let { alert, isStale, ondismiss, onoverwrite, onreload }: Props = $props();

    const isOpen = $derived(isStale || Boolean(alert));

    let last: { alert?: Alert } = {};

    /** What was told last, which stays while the message fades out. */
    const shown = $derived.by(() => {
        if (isOpen) {
            last = { alert };
        }

        return last;
    });
</script>

<!-- Laid over the page, so a message never pushes the text away. -->
<div class={["alert", { open: isOpen }]} role="alert">
    {#if shown.alert}
        <p>{say(shown.alert.key)}</p>
        <button type="button" class="icon-button" aria-label={say("dismiss")} onclick={ondismiss}>
            <Icon name="close" />
        </button>
        {#if shown.alert.detail}<pre>{shown.alert.detail}</pre>{/if}
    {:else}
        <p><strong>{say("changed")}</strong> {say("changedHelp")}</p>
        <div class="choices">
            <button type="button" class="chip" onclick={onoverwrite}>{say("overwrite")}</button>
            <button type="button" class="chip" onclick={onreload}>{say("reload")}</button>
        </div>
    {/if}
</div>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    $away: translateY(8px) scale(0.97);

    .alert {
        @include floating-menu;
        @include away($away, 4px);
        position: fixed;
        inset: auto 16px 16px;
        z-index: 60;
        display: none;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 12px 16px;
        align-items: center;
        max-width: 640px;
        margin: 0 auto;
        padding: 14px 16px;

        &.open {
            display: grid;

            @include here;
        }

        @starting-style {
            &.open {
                opacity: 0;
                transform: $away;
                filter: blur(4px);
            }
        }

        p {
            margin: 0;
            font-size: var(--size-control);
            line-height: 1.5;
        }
    }

    .choices {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
    }

    pre {
        grid-column: 1 / -1;
        max-height: 180px;
        margin: 0;
        padding: 12px 14px;
        border-radius: var(--radius);
        background: var(--wash);
        font: var(--size-small)/1.5 var(--font-mono);
        overflow: auto;
        overflow-wrap: anywhere;
        white-space: pre-wrap;
    }

    .chip {
        @include chip;
    }
</style>
