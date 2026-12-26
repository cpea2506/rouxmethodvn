<script lang="ts">
    import Icon from "../lib/Icon.svelte";
    import { say, type StudioKey } from "./messages.ts";

    interface Props {
        /** Where a lesson is on its way to the site. */
        status: StudioKey;
    }

    let { status }: Props = $props();
</script>

<span class="state" data-tip={say(status)}>
    <span class={["sign", status]}>
        {#if status === "online"}<Icon name="check" size={18} />{/if}
    </span>
    <span class="word">{say(status)}</span>
</span>

<style lang="scss">
    @use "mixins" as *;

    .state {
        display: flex;
        gap: 6px;
        align-items: center;
        color: var(--muted);
        font-size: var(--size-small);
        white-space: nowrap;
        // The word is there to read already, so its tip is only for a phone.
        pointer-events: none;
    }

    // Told apart by shape, since colours already stand for the sections.
    .sign {
        display: grid;
        flex: none;
        place-items: center;
        width: 9px;
        height: 9px;
        border: 2px solid var(--muted);
        border-radius: 50%;
    }

    .unsaved {
        border-color: var(--ink);
        background: var(--ink);
    }

    .online {
        width: 18px;
        height: 18px;
        border: 0;
    }

    .saving,
    .goingOnline {
        width: 14px;
        height: 14px;
        border-color: var(--line-strong);
        border-top-color: var(--ink);
        animation: turn 0.8s linear infinite;

        @include calm {
            animation: none;
        }
    }

    @keyframes turn {
        to {
            transform: rotate(1turn);
        }
    }

    // Only the sign fits here, and a tap on it brings up the word.
    @include narrow {
        .state {
            position: relative;
            justify-content: center;
            width: 18px;
            min-height: 44px;
            pointer-events: auto;
        }

        // Kept for screen readers.
        .word {
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip-path: inset(50%);
        }
    }
</style>
