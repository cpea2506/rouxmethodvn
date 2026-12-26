<script lang="ts">
    import type { SiteContent } from "./content/settings.ts";
    import { said, t } from "./i18n.svelte.ts";
    import { href, linkTo } from "./router.svelte.ts";

    interface Props {
        site: SiteContent;
    }

    let { site }: Props = $props();
</script>

<footer>
    <p>{said(site.footer)} <a {...linkTo(site.archive.href)}>{said(site.archive.label)}.</a></p>
    <p>{said(site.note)} <a href={href("contact")}>{t("navContact")}</a></p>
</footer>

<style lang="scss">
    @use "mixins" as *;

    footer {
        padding: 32px 24px;
        border-top: 1px solid var(--line);
        color: var(--muted);
        font-size: var(--size-small);
        text-align: center;
    }

    p {
        max-width: 52rem;
        margin: 0 auto;
        line-height: 1.6;
    }

    a {
        @include text-link;
    }
</style>
