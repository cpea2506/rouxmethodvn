<script lang="ts">
    import { say } from "./messages.ts";

    interface Props {
        /** Adds what an address leads to, and returns what is wrong if that fails. */
        onadd: (address: string) => Promise<string>;
        close: () => void;
    }

    let { onadd, close }: Props = $props();

    let address = $state("");
    let problem = $state("");
    let isChecking = $state(false);

    async function add(event: SubmitEvent): Promise<void> {
        event.preventDefault();
        isChecking = true;
        problem = await onadd(address);
        isChecking = false;

        if (!problem) {
            close();
        }
    }
</script>

<form class="form" onsubmit={add}>
    <label>
        <span>{say("embedLink")}</span>
        <!-- svelte-ignore a11y_autofocus -->
        <input autofocus placeholder="https://" bind:value={address} oninput={() => (problem = "")} />
    </label>
    {#if problem}<p class="bad" role="alert">{problem}</p>{/if}
    <button class="chip" disabled={!address.trim() || isChecking}>{say(isChecking ? "checking" : "add")}</button>
</form>

<style lang="scss">
    @use "studio" as *;

    label {
        @include labelled;
    }

    input {
        @include field;
    }

    .chip {
        @include chip;
    }

    .bad {
        margin: 0;
        color: var(--bad);
        font-size: var(--size-small);
        line-height: 1.5;
        overflow-wrap: anywhere;
    }
</style>
