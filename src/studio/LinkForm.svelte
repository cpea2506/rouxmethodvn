<script lang="ts">
    import { i18n } from "../lib/i18n.svelte.ts";
    import type { LessonLink } from "./lessons.ts";
    import { say } from "./messages.ts";

    interface Props {
        /** Address the selected text already leads to. */
        href: string | undefined;
        lessons: LessonLink[];
        onapply: (href: string | undefined) => void;
    }

    let { href, lessons, onapply }: Props = $props();

    let link = $state("");

    const address = $derived(link.trim());
    const isLink = $derived(/^(https?:\/\/\S+\.\S+|\/[^\s/\\]\S*)$/.test(address));

    function submit(event: SubmitEvent): void {
        event.preventDefault();

        if (isLink) {
            onapply(address);
        }
    }
</script>

<form class="form" onsubmit={submit}>
    <label>
        <span>{say("linkAddress")}</span>
        <!-- svelte-ignore a11y_autofocus -->
        <input autofocus placeholder={href ?? "https://"} bind:value={link} onfocus={() => (link = href ?? "")} />
    </label>
    <label>
        <span>{say("linkLesson")}</span>
        <select value="" onchange={({ currentTarget }) => onapply(`/${currentTarget.value}`)}>
            <option value="" disabled>{say("choose")}</option>
            {#each lessons as { path, title } (path)}
                <option value={path}>{title[i18n.locale]}</option>
            {/each}
        </select>
    </label>
    <div class="buttons">
        <button class="chip" disabled={!isLink}>{say("apply")}</button>
        {#if href}
            <button type="button" class="chip" onclick={() => onapply(undefined)}>{say("noLink")}</button>
        {/if}
    </div>
</form>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    label {
        @include labelled;
    }

    input {
        @include field;
    }

    select {
        @include dropdown;
    }

    .chip {
        @include chip;
    }

    .buttons {
        display: flex;
        gap: 6px;
    }
</style>
