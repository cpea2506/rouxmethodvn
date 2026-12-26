<script lang="ts">
    import { t } from "./i18n.svelte.ts";
</script>

<!-- An open tab asks for files that a newer version of the site no longer has, so only loading the
page again can help. -->
<div class="failed" role="alert">
    <p>{t("loadFailed")}</p>
    <button type="button" class="button ghost" onclick={() => location.reload()}>{t("reload")}</button>
</div>

<style lang="scss">
    .failed {
        display: grid;
        gap: 12px;
        justify-items: start;
        padding: 24px 0;
    }

    p {
        margin: 0;
        color: var(--muted);
    }
</style>
