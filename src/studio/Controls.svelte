<script lang="ts">
    import Icon from "../lib/Icon.svelte";
    import { HUES, RECOMMENDED, type Hue } from "../lib/content/palette.ts";
    import { MASKED_COLOR, stickerColor } from "../lib/cube/renderer.ts";
    import {
        SCOPES,
        cornerAt,
        inverted,
        markedBy,
        marking,
        problemOf,
        resized,
        type CubeDraft,
        type Mark,
        type Problem,
        type Scope,
        type Tool,
    } from "./draft.ts";
    import { say, type StudioKey } from "./messages.ts";
    import Swatches from "./Swatches.svelte";

    interface Props {
        draft: CubeDraft;
        tool: Tool;
        scope: Scope;
        /** Colour of the next arrow. */
        hue: Hue;
        /** Whether an arrow has its start and waits for its end. */
        isPointing: boolean;
        /** Why the last change was not kept, which shows beside the setting it is about. */
        problem: Problem | undefined;
        onchange: (changes: Partial<CubeDraft>) => void;
    }

    let {
        draft,
        tool = $bindable(),
        scope = $bindable(),
        hue = $bindable(),
        isPointing,
        problem,
        onchange,
    }: Props = $props();

    const FADE = `linear-gradient(135deg, ${stickerColor("F")} 50%, ${stickerColor("F", true)} 50%)`;

    /** Tools with what their sticker turns into, so each shows what a press does. */
    const TOOLS = [
        { name: "grey", color: MASKED_COLOR },
        { name: "fade", color: FADE },
    ] as const satisfies { name: Mark; color: string }[];

    /** Angles by the corner that faces the reader, which cubers tell apart faster than words. */
    const ANGLES: { corner: string; name: StudioKey; yaw: number; pitch: number }[] = [
        { corner: "UFL", name: "frontLeft", yaw: 45, pitch: 33.5 },
        { corner: "UFR", name: "frontRight", yaw: -45, pitch: 33.5 },
        { corner: "DFL", name: "below", yaw: 45, pitch: -33.5 },
        { corner: "UBL", name: "behind", yaw: 135, pitch: 33.5 },
    ];

    const mark = $derived(tool === "arrow" ? undefined : tool);

    /** Tells whether marking the rest instead would leave the cube without colours. */
    const isInvertible = (each: Mark): boolean =>
        markedBy(draft, each).length > 0 && problemOf({ ...draft, ...inverted(draft, each) }) !== "grey";

    const facing = $derived(cornerAt(draft.camera));

    const badAngle = $derived(problem === "view" ? "pitch" : undefined);
    const shownAngle = (field: "yaw" | "pitch"): number => Math.round(draft.camera[field] * 10) / 10;

    function setAngle(field: "yaw" | "pitch", value: number): void {
        if (Number.isFinite(value)) {
            onchange({ camera: { ...draft.camera, [field]: value } });
        }
    }
</script>

<section>
    <h2>{say("stickers")}</h2>
    <div class="segments" role="group" aria-label={say("stickers")}>
        {#each TOOLS as { name, color }}
            <button
                type="button"
                class={{ active: tool === name }}
                aria-pressed={tool === name}
                onclick={() => (tool = name)}
            >
                <span class="swatch" style:--color={color}></span>
                {say(name)}
            </button>
        {/each}
        <button
            type="button"
            class={{ active: tool === "arrow" }}
            aria-pressed={tool === "arrow"}
            onclick={() => (tool = "arrow")}
        >
            <span class="icon"><Icon name="arrow-right" /></span>
            {say("arrow")}
        </button>
    </div>
    {#if mark}
        <div class="row">
            <span class="note" id="scopes">{say("scope")}</span>
            <div class="segments" role="group" aria-labelledby="scopes">
                {#each SCOPES as name}
                    <button
                        type="button"
                        class={{ active: scope === name }}
                        aria-pressed={scope === name}
                        onclick={() => (scope = name)}
                    >
                        {say(`scope-${name}`)}
                    </button>
                {/each}
            </div>
        </div>
        <div class="chips pair">
            <button
                type="button"
                class="chip"
                disabled={!isInvertible(mark)}
                onclick={() => onchange(inverted(draft, mark))}
            >
                {say("invert")}
            </button>
            <button
                type="button"
                class="chip"
                disabled={!markedBy(draft, mark).length}
                onclick={() => onchange(marking(draft, mark, []))}
            >
                {say("unmark")}
            </button>
        </div>
    {:else}
        <div class="row">
            <span class="note">{say("arrowColor")}</span>
            <Swatches hues={RECOMMENDED} value={hue} shown={(each) => HUES[each]} onpick={(next) => (hue = next)} />
        </div>
        <div class="row next">
            <p class="note" role="status">{say(isPointing ? "arrowTo" : "arrowFrom")}</p>
            <button type="button" class="chip" disabled={!draft.arrows.length} onclick={() => onchange({ arrows: [] })}>
                {say("unmark")}
            </button>
        </div>
    {/if}
    {#if problem === "grey"}
        <p class="note bad" role="status">{say("problemGrey")}</p>
    {/if}
</section>

<section>
    <h2>{say("angle")}</h2>
    <div class="chips angles" role="group" aria-label={say("angle")}>
        {#each ANGLES as { corner, name, yaw, pitch }}
            <button
                type="button"
                class={["chip", { active: corner === facing }]}
                aria-pressed={corner === facing}
                aria-label={`${corner}, ${say(name)}`}
                data-tip={say(name)}
                onclick={() => onchange({ camera: { yaw, pitch } })}
            >
                {corner}
            </button>
        {/each}
    </div>
    <div class="numbers">
        {#each ["yaw", "pitch"] as const as field}
            <label>
                <span class={{ bad: field === badAngle }}>
                    {say(field === badAngle ? "problemView" : field)}
                    <span class="star" aria-hidden="true">*</span>
                </span>
                <input
                    type="number"
                    step="any"
                    required
                    value={shownAngle(field)}
                    aria-invalid={field === badAngle}
                    oninput={(event) => setAngle(field, event.currentTarget.valueAsNumber)}
                    onblur={(event) => {
                        // An emptied field was never kept, so it shows the angle the cube still has.
                        if (!event.currentTarget.value) {
                            event.currentTarget.value = String(shownAngle(field));
                        }
                    }}
                />
            </label>
        {/each}
    </div>
</section>

<section class="row">
    <h2 id="cube-size">{say("cubeSize")}</h2>
    <div class="segments" role="group" aria-labelledby="cube-size">
        {#each [3, 4] as const as size}
            <button
                type="button"
                class={{ active: draft.size === size }}
                aria-pressed={draft.size === size}
                onclick={() => draft.size !== size && onchange(resized(draft, size))}
            >
                {size}x{size}
            </button>
        {/each}
    </div>
</section>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    @include section;

    // Columns of one width keep every choice of a set on one row.
    .chips {
        display: grid;
        gap: 4px;

        .chip {
            padding: 0;
        }
    }

    .swatch {
        display: inline-block;
        width: 11px;
        height: 11px;
        margin-right: 6px;
        vertical-align: -1px;
        border: 1px solid var(--line-strong);
        border-radius: 3px;
        background: var(--color);
    }

    .icon {
        display: inline-block;
        margin-right: 4px;
        vertical-align: -3px;

        :global(svg) {
            display: block;
            width: 15px;
            height: 15px;
        }
    }

    .pair {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .angles {
        grid-template-columns: repeat(4, minmax(0, 1fr));
    }

    .segments {
        @include segments;
    }

    // A switch with its name in front, where a line for the name would only add height.
    .row {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr);
        gap: 12px;
        align-items: center;
    }

    .next {
        grid-template-columns: minmax(0, 1fr) auto;
    }

    .numbers {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;

        label {
            @include labelled;

            // Doubled so the colour wins over the muted one of every label.
            > .bad.bad {
                color: var(--bad);
            }
        }
    }

    input[type="number"] {
        @include field;

        font-family: var(--font-mono);

        &:invalid,
        &[aria-invalid="true"] {
            border-color: var(--bad);
        }
    }
</style>
