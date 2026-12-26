<script lang="ts">
    import CubeView from "../lib/CubeView.svelte";
    import type { Hue } from "../lib/content/palette.ts";
    import type { ViewMode } from "../lib/content/types.ts";
    import type { View } from "../lib/cube/view.ts";
    import Algorithm from "./Algorithm.svelte";
    import Controls from "./Controls.svelte";
    import CubeTitle from "./CubeTitle.svelte";
    import Scramble from "./Scramble.svelte";
    import {
        fieldsOf,
        draftOf,
        fadedPlaces,
        mainAlg,
        placeAtStart,
        pointed,
        problemOf,
        reachOf,
        startOf,
        toggled,
        type CubeDraft,
        type Problem,
        type Scope,
        type Tool,
    } from "./draft.ts";
    import type { CubeBlock } from "./lessons.ts";
    import { say } from "./messages.ts";
    import { panel, type Tab } from "./panel.svelte.ts";

    interface Props {
        cube: CubeBlock;
        /** Cleared where the words beside the cube already name it. */
        isNamed?: boolean;
        onchange: (changes: Partial<Pick<CubeBlock, "fields" | "enTitle" | "enAlgs">>) => void;
    }

    let { cube, isNamed = true, onchange }: Props = $props();

    const TABS = ["algorithm", "display"] as const satisfies Tab[];

    let problem = $state<Problem>();
    let tool = $state<Tool>("grey");
    let scope = $state<Scope>("sticker");
    let hue = $state<Hue>("grey");
    /** Where the arrow being drawn starts, until its other end is pressed. */
    let from = $state<number>();
    let view = $state<CubeView>();
    let mode = $state<ViewMode>("back");

    const draft = $derived(draftOf(cube.fields));
    const initial = $derived(startOf(draft));
    const faded = $derived(fadedPlaces(draft));
    const label = $derived(draft.title || say("cube"));

    /** Keeps a change only when the cube can still be saved, so the lesson always can. */
    function change(changes: Partial<CubeDraft>): void {
        const next = { ...draft, ...changes };

        problem = problemOf(next);

        if (problem) {
            return;
        }

        const fields = fieldsOf(next);

        // Drawing the cube reports its angle once, which must not turn an old card into a new one.
        if (JSON.stringify(fields) === JSON.stringify(fieldsOf(draft))) {
            return;
        }

        onchange({ fields, ...(changes.algs ? { enAlgs: null } : {}) });
    }

    /** Marks what a click is about, and shows the tool that did it. */
    function pick(slot: number, movesDone: number): void {
        panel.tab = "display";

        if (tool === "arrow") {
            point(placeAtStart(draft, slot, movesDone));
        } else {
            change(toggled(draft, tool, scope, slot, movesDone));
        }
    }

    /** Takes one end of an arrow, or lets go of the first where it is pressed again. */
    function point(place: number): void {
        const start = from;

        view?.seek(0);
        from = start === undefined ? place : undefined;

        if (start !== undefined && start !== place) {
            change(pointed(draft, { from: start, to: place, hue }));
        }
    }

    function choose(next: Tool): void {
        tool = next;
        from = undefined;

        if (next === "arrow") {
            view?.seek(0);
        }
    }

    function turn(angle: View | undefined): void {
        if (angle) {
            change({ camera: { yaw: angle.yaw, pitch: angle.pitch } });
        }
    }

    /** Changes how the cube is drawn here, which is also how readers get a still picture. */
    function chooseMode(next: ViewMode): void {
        mode = next;

        if (draft.still) {
            change({ still: next });
        }
    }
</script>

<div class={["cube", { pinned: isNamed }]}>
    <CubeView
        bind:this={view}
        alg={mainAlg(draft)}
        {initial}
        {faded}
        arrows={draft.arrows}
        {label}
        showMoves={false}
        bind:camera={() => draft.camera, turn}
        bind:mode={() => draft.still ?? mode, chooseMode}
        editor={{
            onpick: pick,
            reach: (slot, movesDone) => (tool === "arrow" ? [slot] : reachOf(draft, scope, slot, movesDone)),
            held: from,
        }}
    />
    <div class="segments" role="group" aria-label={label}>
        {#each TABS as tab}
            <button
                type="button"
                class={{ active: panel.tab === tab }}
                aria-pressed={panel.tab === tab}
                onclick={() => (panel.tab = tab)}
            >
                {say(tab)}
            </button>
        {/each}
    </div>
</div>

<!-- Both stay on the page, so a line that is still wrong is kept while the other is open. -->
<div class="tab" hidden={panel.tab !== "algorithm"}>
    <div class="words">
        {#if isNamed}
            <CubeTitle
                title={draft.title}
                enTitle={cube.enTitle}
                onchange={(title) => change({ title })}
                onentitle={(enTitle) => onchange({ enTitle })}
            />
        {/if}
        <Scramble {draft} onchange={change} />
    </div>
    <Algorithm {draft} onchange={change} />
</div>
<div class="tab" hidden={panel.tab !== "display"}>
    <Controls
        {draft}
        bind:tool={() => tool, choose}
        bind:scope
        bind:hue
        isPointing={from !== undefined}
        {problem}
        onchange={change}
    />
    <label class="check">
        <input
            type="checkbox"
            bind:checked={() => Boolean(draft.still), (isStill) => change({ still: isStill ? mode : null })}
        />
        {say("still")}
    </label>
</div>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    .segments {
        @include segments;
    }

    .tab:not([hidden]) {
        display: grid;
        gap: 20px;
    }

    .cube:not(.pinned) {
        margin-bottom: 16px;
    }

    .words {
        display: grid;
        gap: 8px;
    }

    .check {
        @include check;
    }

    // Stays in sight above its settings, and small enough on a low window to leave them half of the panel.
    .pinned {
        position: sticky;
        top: -20px;
        z-index: 2;
        margin: -20px 0 0;
        padding: 20px 0 16px;
        background: var(--bg);

        // The panel is a low sheet at this width, with the lesson and its cube above it.
        @include below($panel) {
            position: static;
            background: none;
        }
    }

    .cube {
        // The row for the buttons keeps its height before the first move is typed.
        :global(.cube-view) {
            grid-template-rows: auto 52px;
            max-width: clamp(190px, 26dvh, 264px);
            margin: 0 auto 14px;

            @include touch {
                // Smaller stickers are hard to press with a finger.
                min-width: 300px;
                grid-template-rows: auto 56px;
            }
        }
    }
</style>
