<script lang="ts">
    import Icon from "./Icon.svelte";
    import { shade } from "./content/palette.ts";
    import type { ContactContent, SiteContent } from "./content/settings.ts";
    import { i18n, said, t } from "./i18n.svelte.ts";
    import { reportAt } from "./report.ts";
    import { linkTo, trail } from "./router.svelte.ts";

    interface Props {
        content: ContactContent;
        site: SiteContent;
        /** Day the newest lesson was saved, as `2026-12-24`. */
        date: string;
    }

    let { content, site, date }: Props = $props();

    const EGG_WORD = "roux";
    const EGG_MS = 3200;

    let isEgg = $state(false);

    const updated = $derived(
        new Intl.DateTimeFormat(i18n.locale, { dateStyle: "long", timeZone: "UTC" }).format(new Date(date)),
    );

    // Typing the word anywhere spins the avatars, which nothing on the page hints at.
    $effect(() => {
        let typed = "";
        let timer: ReturnType<typeof setTimeout>;

        const onKeydown = (event: KeyboardEvent) => {
            if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) {
                return;
            }

            typed = (typed + event.key.toLowerCase()).slice(-EGG_WORD.length);

            if (typed !== EGG_WORD) {
                return;
            }

            isEgg = true;
            clearTimeout(timer);
            timer = setTimeout(() => (isEgg = false), EGG_MS);
        };

        // Avoids `svelte:window` because Bun's dev server leaves its window target undefined.
        window.addEventListener("keydown", onKeydown);

        return () => {
            window.removeEventListener("keydown", onKeydown);
            clearTimeout(timer);
        };
    });
</script>

<section class="contact">
    <p class="kicker">{said(content.kicker)}</p>
    <h1 id="page-title" tabindex="-1">{said(content.title)}</h1>
    <p class="lead">{said(content.lead)}</p>

    <ul class="people">
        {#each content.people as { name, initials, role, color }, i}
            <li style:--accent={shade(color) ?? "var(--ink)"} style:--i={i}>
                <span class={["avatar", { spin: isEgg }]} aria-hidden="true">{initials}</span>
                <h2>{name}</h2>
                <p>{said(role)}</p>
            </li>
        {/each}
    </ul>

    {#if isEgg}
        <p class="egg" role="status">{t("contactEgg")}</p>
    {/if}

    <div class="thanks" style:--i="3">
        <h2>{said(content.thanks.title)}</h2>
        <p>{said(content.thanks.text)}</p>
        <a {...linkTo(`${site.repository}/graphs/contributors`)}>{t("contactContributors")}</a>
    </div>

    <div class="actions" style:--i="4">
        <a class="button" {...linkTo(reportAt(site.repository, trail.from))}>
            {t("contactReport")}
            <Icon name="arrow-right" size={18} />
        </a>
        <a class="button ghost" {...linkTo(site.archive.href)}>{said(site.archive.label)}</a>
    </div>

    <div class="notes" style:--i="5">
        <p>{t("contactUpdated", { date: updated })}</p>
    </div>
</section>

<style lang="scss">
    @use "mixins" as *;

    .contact {
        max-width: 52rem;
        margin: 0 auto;
    }

    .kicker {
        @include kicker;
    }

    .lead {
        @include introduction;

        margin-top: 16px;
    }

    .people {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 48px;
        margin: 56px 0 0;
        padding: 0;
        list-style: none;

        li {
            display: grid;
            justify-items: start;
            gap: 6px;
        }
    }

    .avatar {
        display: grid;
        place-items: center;
        width: 72px;
        height: 72px;
        margin-bottom: 10px;
        border-radius: 50%;
        background: color-mix(in srgb, var(--accent) 14%, var(--bg));
        color: var(--accent);
        font-size: var(--size-heading);
        font-weight: 600;
        letter-spacing: -0.02em;
        transition: transform 0.4s var(--ease);
    }

    h2 {
        margin: 0;

        @include section-heading;
    }

    .people p {
        max-width: 22rem;
        margin: 0;
        color: var(--muted);
        line-height: 1.5;
    }

    .egg {
        margin: 24px 0 0;
        color: var(--link);
        font-family: var(--font-mono);
        font-size: var(--size-control);
        animation: rise 0.6s var(--ease) backwards;
    }

    .notes {
        margin-top: 40px;
        color: var(--muted);
        font-size: var(--size-small);

        p {
            margin: 0;
        }
    }

    .thanks {
        margin-top: 48px;
        padding-top: 32px;
        border-top: 1px solid var(--line);

        p {
            max-width: 38rem;
            margin: 8px 0 12px;
            color: var(--muted);
            line-height: 1.6;
        }

        a {
            @include text-link;

            @include touch {
                display: inline-flex;
                align-items: center;
                min-height: 44px;
            }
        }
    }

    .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        margin-top: 40px;
    }

    // A page seen rarely can spend more motion, with each part arriving after the last.
    .kicker,
    h1,
    .lead,
    .people li,
    .thanks,
    .actions,
    .notes {
        animation: rise 0.8s var(--ease) backwards;
        animation-delay: calc(var(--i, 0) * 110ms);
    }

    @keyframes rise {
        from {
            opacity: 0;
            transform: translateY(28px);
            filter: blur(8px);
        }
    }

    // The avatar lands a beat after its card and overshoots because it is the focal point.
    .avatar {
        animation: pop 0.7s cubic-bezier(0.34, 1.4, 0.64, 1) backwards;
        animation-delay: calc(var(--i, 0) * 110ms + 180ms);
    }

    @keyframes pop {
        from {
            opacity: 0;
            transform: scale(0.6);
        }
    }

    // The entrance stays in the list, or it would play again when the spin ends.
    .avatar.spin {
        animation-name: pop, spin;
        animation-duration: 0.7s, 0.9s;
        animation-delay: calc(var(--i, 0) * 110ms + 180ms), 0s;
    }

    @keyframes spin {
        50% {
            transform: rotate(180deg) scale(1.12);
        }
        to {
            transform: rotate(360deg);
        }
    }

    @include precise-pointer {
        .people li:hover .avatar {
            transform: scale(1.06) rotate(-4deg);
        }
    }

    @include calm {
        .kicker,
        h1,
        .lead,
        .people li,
        .thanks,
        .actions,
        .notes {
            animation-name: fade;
        }

        .avatar,
        .avatar.spin {
            animation-name: fade;
            animation-delay: 0ms;
            transition: none;
        }
    }

    @include narrow {
        .people {
            grid-template-columns: minmax(0, 1fr);
            gap: 36px;
            margin-top: 40px;
        }
    }
</style>
