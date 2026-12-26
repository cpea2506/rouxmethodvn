<script lang="ts">
    import GrowingField from "./GrowingField.svelte";
    import { say } from "./messages.ts";

    interface Props {
        src: string;
        /** Shows what another address leads to, and returns what is wrong if that fails. */
        onchange: (address: string) => Promise<string>;
    }

    let { src, onchange }: Props = $props();

    /** Link that is being typed, or that turned out not to work. */
    let typed = $state<string>();
    let problem = $state("");

    /** Waits for the end of the typing, since a link that is not known is looked up on the web. */
    async function change(address: string): Promise<void> {
        problem = address === src ? "" : await onchange(address);

        if (!problem) {
            typed = undefined;
        }
    }
</script>

<label>
    <span class={{ bad: problem }} role="status">{problem || say("embedLink")}</span>
    <GrowingField
        bind:value={() => typed ?? src, (text) => (typed = text)}
        onchange={({ currentTarget }) => change(currentTarget.value)}
        onkeyup={({ key, currentTarget }) => key === "Enter" && currentTarget.blur()}
    />
</label>

<style lang="scss">
    @use "studio" as *;

    label {
        @include labelled;

        > .bad.bad {
            color: var(--bad);
        }
    }
</style>
