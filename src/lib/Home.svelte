<script lang="ts">
    import CubeView from "./CubeView.svelte";
    import Icon from "./Icon.svelte";
    import { playedAlg } from "./content/algtext.ts";
    import { buildFigure, cubeSpec } from "./content/case.ts";
    import type { HomeContent } from "./content/settings.ts";
    import { said, t } from "./i18n.svelte.ts";
    import { targetOf } from "./links.ts";
    import { linkTo } from "./router.svelte.ts";
    import { parseAlg } from "./cube/notation.ts";
    import { lookOf } from "./cube/snapshot.ts";
    import { algOf, startOf } from "./solve.ts";

    interface Props {
        content: HomeContent;
        /** Totals to count up to, which a preview of the page cannot know. */
        stats?: { target: number; label: string }[];
        accentOf: (path: string) => string;
    }

    let { content, stats = [], accentOf }: Props = $props();

    const { solve } = $derived(content);
    const stages = $derived(solve.stages.map(({ name, alg }) => ({ label: name, moves: parseAlg(alg).length })));

    const COUNT_MS = 900;

    /** How far the totals have counted up. */
    let progress = $state(1);

    // The page a reader lands on already shows the totals, so only a later visit counts up to them.
    $effect(() => {
        const isLanding = document.documentElement.dataset.first !== undefined;

        if (isLanding || matchMedia("(prefers-reduced-motion: reduce)").matches) {
            return;
        }

        const start = performance.now();

        let frame = requestAnimationFrame(function tick(now) {
            // The time of a frame can lie just before the effect that asked for it.
            progress = Math.min(Math.max(now - start, 0) / COUNT_MS, 1);

            if (progress < 1) {
                frame = requestAnimationFrame(tick);
            }
        });

        return () => cancelAnimationFrame(frame);
    });

    let at = $state(0);
    const selected = $derived(content.steps.items[at] ?? content.steps.items[0]);
    const figure = $derived(selected && buildFigure(selected.short, cubeSpec(selected.cube)));
</script>

<div class="home">
    <section class="stage" aria-label={said(content.title)}>
        <div class="copy">
            <p class="kicker">{said(content.kicker)}</p>
            <h1 id="page-title" tabindex="-1">{said(content.title)}</h1>
            <p class="lead">{said(content.lead)}</p>
            <div class="cta">
                {#each content.buttons as { label, href }, i}
                    <a class={["button", { ghost: i }]} {...linkTo(href)}>
                        {said(label)}{#if !i}&nbsp;<Icon name="arrow-right" size={18} />{/if}
                    </a>
                {/each}
            </div>
        </div>
        <div class="cube">
            <CubeView
                alg={algOf(solve)}
                initial={startOf(solve)}
                {stages}
                label={said(content.title)}
                size="hero"
                showMoves={false}
                autoplay
            />
        </div>
        <p class="credit">{said(solve.caption)}</p>
    </section>

    {#if stats.length}
        <dl class="stats">
            {#each stats as { target, label } (label)}
                <div>
                    <dt>{label}</dt>
                    <dd>{Math.round(target * (1 - (1 - progress) ** 3))}</dd>
                </div>
            {/each}
        </dl>
    {/if}

    <section aria-labelledby="stages-title">
        <h2 id="stages-title">{said(content.steps.title)}</h2>
        <p class="intro">{said(content.steps.lead)}</p>
        <div class="explorer">
            <div class="rows" role="group" aria-label={said(content.steps.title)}>
                {#each content.steps.items as step, i}
                    <button
                        type="button"
                        aria-pressed={step === selected}
                        style:--accent={accentOf(targetOf(step.href)?.path ?? "")}
                        class={{ active: step === selected }}
                        onclick={() => (at = i)}
                    >
                        <span class="number">{i + 1}</span>
                        <span class="text">
                            <strong>{step.name}</strong>
                            <span>{said(step.text)}</span>
                        </span>
                    </button>
                {/each}
            </div>
            {#if selected && figure}
                <div class="panel">
                    <CubeView
                        alg={playedAlg(figure.algs, Boolean(figure.steps))}
                        {...lookOf(figure)}
                        label={`${selected.short} — ${selected.name}`}
                        size="card"
                    />
                    <a class="button" {...linkTo(selected.href)}>
                        {t("stageOpen", { step: selected.short })}
                        <Icon name="arrow-right" size={18} />
                    </a>
                </div>
            {/if}
        </div>
    </section>

    <section aria-labelledby="paths-title">
        <h2 id="paths-title">{said(content.paths.title)}</h2>
        <ul class="paths">
            {#each content.paths.items as { title, text, href }}
                <li>
                    <a {...linkTo(href)}>
                        <strong>{said(title)}</strong>
                        <span>{said(text)}</span>
                    </a>
                </li>
            {/each}
        </ul>
    </section>

    <section aria-labelledby="more-title">
        <h2 id="more-title">{said(content.more.title)}</h2>
        <ul class="more">
            {#each content.more.items as { label, href }}
                <li><a {...linkTo(href)}>{said(label)}</a></li>
            {/each}
        </ul>
    </section>
</div>

<style lang="scss">
    @use "mixins" as *;

    // Moves what is in a row and not the row, so its text never wraps again on the way.
    @mixin nudged {
        > * {
            transition: transform 0.2s var(--ease);
        }

        &:active > * {
            transform: translateX(8px);
        }

        @include hover-capable {
            &:hover > * {
                transform: translateX(8px);
            }
        }

        @include calm {
            &:is(:hover, :active) > * {
                transform: none;
            }
        }
    }

    .home {
        display: grid;
        gap: 88px;
        max-width: 1180px;
        margin: 0 auto;
        padding: 24px 0 24px;
    }
    .stats {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 24px 72px;
        margin: -24px 0 0;

        div {
            display: grid;
            justify-items: center;
            gap: 2px;
        }

        dd {
            margin: 0;
            font-size: clamp(2rem, 5vw, 2.75rem);
            font-variant-numeric: tabular-nums;
            font-weight: 600;
            letter-spacing: -0.03em;
        }

        dt {
            order: 1;
            color: var(--muted);
            font-size: var(--size-control);
        }
    }
    // The cube is the product, so it sits alone in the middle of a wide stage.
    .stage {
        display: grid;
        grid-template-columns: minmax(0, 1.5fr) minmax(300px, 460px) minmax(0, 0.7fr);
        grid-template-rows: auto 1fr;
        align-items: end;
        gap: 0 24px;
        padding: 40px;
        border-radius: 28px;
        background: radial-gradient(ellipse at 50% 42%, var(--surface) 0, var(--stage) 70%);
    }
    .copy {
        grid-column: 1;
        grid-row: 1 / 3;
        align-self: end;
        padding-bottom: 8px;
    }
    .cube {
        grid-column: 2;
        grid-row: 1 / 3;
    }
    .credit {
        grid-column: 3;
        grid-row: 1;
        align-self: start;
        justify-self: end;
        max-width: 26ch;
        margin: 0;
        color: var(--muted);
        font-size: var(--size-small);
        text-align: right;
    }
    .kicker {
        @include kicker;
    }
    h1 {
        margin: 0 0 16px;
        font-size: clamp(2.2rem, 3.8vw, 3.4rem);
        line-height: 1.04;
    }
    .lead {
        @include introduction;

        max-width: 34ch;
    }
    .cta {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        margin-top: 24px;
    }
    h2 {
        margin: 0 0 12px;

        @include section-heading;
    }
    .intro {
        max-width: 56ch;
        margin: 0 0 32px;
        color: var(--muted);
    }
    // A numbered index works as the table of contents while the cube shows the selected step.
    .explorer {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 340px;
        gap: 56px;
        align-items: start;
    }
    .rows {
        border-bottom: 1px solid var(--ink);

        button {
            display: grid;
            grid-template-columns: 72px 1fr;
            gap: 16px;
            width: 100%;
            padding: 24px 12px 24px 0;
            border: 0;
            border-top: 1px solid var(--ink);
            background: none;
            color: var(--ink);
            text-align: left;
            cursor: pointer;

            @include nudged;
        }
    }
    .number {
        font-size: 2.6rem;
        font-weight: 300;
        line-height: 1;
        color: var(--muted);
    }
    .text {
        strong {
            display: block;
            color: var(--accent);
            font-size: var(--size-heading);
            line-height: 1.2;
        }

        span {
            display: block;
            max-width: 52ch;
            margin-top: 6px;
            color: var(--muted);
        }
    }
    .rows button.active .number {
        color: var(--accent);
    }
    .rows button.active > * {
        transform: translateX(12px);
    }
    .panel {
        position: sticky;
        top: calc(var(--topbar) + 24px);
        display: grid;
        gap: 16px;
        justify-items: center;
    }
    .paths,
    .more {
        display: grid;
        gap: 0;
        margin: 0;
        padding: 0;
        list-style: none;
    }
    .paths {
        a {
            display: grid;
            gap: 4px;
            padding: 18px 8px 18px 0;
            border-top: 1px solid var(--line-strong);
            text-decoration: none;

            @include nudged;
        }

        li:last-child a {
            border-bottom: 1px solid var(--line-strong);
        }

        span {
            color: var(--muted);
            font-size: var(--size-control);
        }
    }
    .more {
        grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));

        a {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            width: 100%;
            padding: 14px 16px;
            border-bottom: 1px solid var(--line-strong);
            text-decoration: none;
            font-weight: 500;

            @include pressable;
        }
    }
    @include hover-capable {
        .more a:hover {
            background: var(--wash);
        }
    }
    @include below(980px) {
        .stage {
            grid-template-columns: 1fr;
            grid-template-rows: none;
            padding: 24px 20px 32px;
        }

        .cube,
        .copy,
        .credit {
            grid-column: 1;
            grid-row: auto;
        }

        .cube {
            order: 1;
        }

        .copy {
            order: 2;
            margin-top: 24px;
        }

        .credit {
            order: 3;
            justify-self: start;
            max-width: none;
            margin-top: 20px;
            text-align: left;
        }

        .explorer {
            grid-template-columns: 1fr;
            gap: 32px;
        }

        .panel {
            position: static;
        }

        .rows button {
            grid-template-columns: 48px 1fr;
            padding-block: 18px;
        }

        .number {
            font-size: 1.8rem;
        }
    }
</style>
