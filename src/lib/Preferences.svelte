<script lang="ts">
    import Icon from "./Icon.svelte";
    import { i18n, setLocale, t } from "./i18n.svelte.ts";
    import { LOCALES } from "./types.ts";
    import { sound, toggleSound } from "./sound.svelte.ts";
    import { cycleTheme, theme } from "./theme.svelte.ts";

    const themeName = $derived(
        theme.mode === "auto" ? t("themeAuto") : theme.mode === "dark" ? t("themeDark") : t("themeLight"),
    );
    const soundLabel = $derived(t(sound.isOn ? "soundOn" : "soundOff"));
</script>

<div class="languages" role="group" aria-label={t("languageLabel")}>
    {#each LOCALES as locale}
        <button
            type="button"
            class={{ active: i18n.locale === locale }}
            aria-pressed={i18n.locale === locale}
            onclick={() => setLocale(locale)}
        >
            {locale.toUpperCase()}
        </button>
    {/each}
</div>

<button type="button" class="icon-button sound" onclick={toggleSound} aria-label={soundLabel} data-tip={soundLabel}>
    <Icon name={sound.isOn ? "sound" : "sound-off"} />
</button>

<button
    type="button"
    class="icon-button theme"
    onclick={cycleTheme}
    aria-label={t("themeLabel", { theme: themeName })}
    data-tip={t("themeLabel", { theme: themeName })}
>
    <Icon name={theme.mode === "auto" ? "auto" : theme.mode === "dark" ? "moon" : "sun"} />
</button>

<style lang="scss">
    @use "mixins" as *;

    .languages {
        @include segments;

        button {
            min-width: 36px;
            padding: 0;
            font: 600 var(--size-tiny) var(--font-mono);
        }
    }
</style>
