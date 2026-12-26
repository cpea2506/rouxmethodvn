<script module lang="ts">
    import type { Arrow, ViewMode } from "./content/types.ts";
    import { DEFAULT_VIEW, MAX_PITCH, type View } from "./cube/view.ts";
    import { CubePlayer } from "./cube/player.ts";

    const KEY_ROTATE_STEP = 10;
    /** Share of the canvas a cube with several views keeps, which leaves the corner to the back view. */
    const FRONT_SHARE = 0.86;
    /** As long as the back view takes to fade. */
    const GLIDE_MS = 180;
    const VIEW_OPTIONS = [
        { mode: "back", icon: "back-view", label: "viewBack", hint: "viewBackHint" },
        {
            mode: "see-through",
            icon: "see-through",
            label: "viewSeeThrough",
            hint: "viewSeeThroughHint",
        },
    ] as const;

    const ROTATE_KEYS: Record<string, [yaw: number, pitch: number]> = {
        ArrowLeft: [-KEY_ROTATE_STEP, 0],
        ArrowRight: [KEY_ROTATE_STEP, 0],
        ArrowUp: [0, -KEY_ROTATE_STEP],
        ArrowDown: [0, KEY_ROTATE_STEP],
    };

    /** Stands in until a cube is mounted, shared because a lesson can hold hundreds of cubes. */
    const EMPTY_PLAYER = new CubePlayer({ alg: "" });
</script>

<script lang="ts">
    import { onMount, untrack } from "svelte";
    import { cubicOut } from "svelte/easing";
    import { Tween } from "svelte/motion";
    import Icon from "./Icon.svelte";
    import { t } from "./i18n.svelte.ts";
    import type { Facelets } from "./cube/model.ts";
    import { Grab } from "./cube/grab.ts";
    import { outlineStickers, stickerAt } from "./cube/hit.ts";
    import CubeControls from "./CubeControls.svelte";
    import { MAX_FRAME_MS, Spin } from "./cube/spin.ts";
    import { sizeOf } from "./cube/model.ts";
    import { drawArrows } from "./cube/arrows.ts";
    import { drawCube } from "./cube/renderer.ts";
    import { playTurn, wakeSound } from "./sound.svelte.ts";

    interface Props {
        alg?: string;
        /** Where the cube starts, otherwise the position that `alg` solves. */
        initial?: Facelets;
        /** Sticker positions at the start to fade, so the others stand out. */
        faded?: readonly number[];
        /** Arrows between stickers, which show until the first move is made. */
        arrows?: readonly Arrow[];
        view?: View;
        label: string;
        autoplay?: boolean;
        size?: "card" | "hero";
        /** Show the sequence of moves under the cube. */
        showMoves?: boolean;
        /** Named runs of moves, shown as a progress strip that also seeks. */
        stages?: readonly { label: string; moves: number }[];
        /** Index of the move being played, or -1, so text outside the cube can follow along. */
        activeIndex?: number;
        /** Lets the reader pick stickers. The moves and the angle then survive a change of colours. */
        editor?: {
            onpick: (slot: number, movesDone: number) => void;
            /** Returns every sticker that a click on this one is about. */
            reach: (slot: number, movesDone: number) => number[];
            /** Outlined until the next click, such as the sticker an arrow starts from. */
            held?: number;
        };
        /** The angle being edited, which dragging changes too. */
        camera?: View;
        mode?: ViewMode;
        /** Shows a picture of the start, with nothing to press or to turn. */
        still?: boolean;
    }

    let {
        alg = "",
        initial,
        faded,
        arrows = [],
        view = DEFAULT_VIEW,
        label,
        autoplay = false,
        size = "card",
        showMoves = true,
        stages = [],
        activeIndex = $bindable(-1),
        editor,
        camera = $bindable(),
        mode = $bindable(size === "card" ? "back" : "cube"),
        still = false,
    }: Props = $props();

    const prefersReducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

    let canvas = $state<HTMLCanvasElement>();
    let backCanvas = $state<HTMLCanvasElement>();
    let root = $state<HTMLDivElement>();
    let player = $state.raw(EMPTY_PLAYER);
    let current = $state<View>({ ...DEFAULT_VIEW });
    // Bumped each frame so the token list and play button follow the player.
    let revision = $state(0);
    let isVisible = false;
    let frameRequest = 0;
    let lastTime = 0;
    let hasAutoplayed = false;
    let hovered: { isBack: boolean; slots: number[] } | null = null;
    let playedAlg = "";
    // A cube that starts on its own stays silent until the reader takes over.
    let isHeard = false;

    const hasViews = $derived(size === "card");
    const activeMode = $derived<ViewMode>(hasViews ? mode : "cube");
    /** The same in every view, so the cube never changes its size. */
    const share = $derived(hasViews ? FRONT_SHARE : 1);
    const activeOption = $derived(VIEW_OPTIONS.find((option) => option.mode === activeMode));
    const hasMoves = $derived(player.length > 0);
    const cubeSize = $derived(sizeOf(player.states[0] ?? []));

    const progress = $derived.by(() => {
        void revision;

        return player.progress;
    });
    const isPlaying = $derived.by(() => {
        void revision;

        return player.isPlaying;
    });
    const movesDone = $derived(Math.round(progress));
    /** The move in progress or the last one applied, and nothing before the first move. */
    const activeMove = $derived(progress < 1e-6 ? -1 : Math.ceil(progress - 1e-6) - 1);

    $effect(() => {
        activeIndex = activeMove;
    });

    const middle = () => (activeMode === "back" ? 0 : 1);

    /** From 0 in the corner opposite the back view to 1 in the middle, where the cube glides without it. */
    const centring = new Tween(untrack(middle), {
        duration: prefersReducedMotion ? 0 : GLIDE_MS,
        easing: cubicOut,
    });

    const spin = new Spin(rotateBy);
    const grab = new Grab(spin, rotateBy);

    export function seek(movesDone: number): void {
        player.seek(movesDone);
        redraw();
    }

    function createPlayer(): CubePlayer {
        try {
            return new CubePlayer({ alg, initial, faded });
        } catch {
            return new CubePlayer({ alg: "", initial, faded });
        }
    }

    const homeView = (): View => ({ ...DEFAULT_VIEW, ...view });

    function goHome(): void {
        spin.stop();
        current = homeView();
        draw();
    }

    /** An angle in whole degrees, because it is saved and no hand aims at a fraction. */
    const rounded = (from: View): View => ({
        ...from,
        yaw: ((Math.round(from.yaw) % 360) + 360) % 360,
        pitch: Math.round(from.pitch),
    });

    const isSameView = (a: View, b: View) => a.yaw === b.yaw && a.pitch === b.pitch;

    function prepare(target: HTMLCanvasElement) {
        const cssSize = target.clientWidth;
        const ctx = target.getContext("2d");

        if (!cssSize || !ctx) {
            return null;
        }

        const ratio = window.devicePixelRatio || 1;
        const pixels = Math.round(cssSize * ratio);

        if (target.width !== pixels || target.height !== pixels) {
            target.width = pixels;
            target.height = pixels;
        }

        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.clearRect(0, 0, cssSize, cssSize);

        return { ctx, cssSize };
    }

    /** Frees the pixels of a cube out of sight, since phones limit them and a lesson has hundreds. */
    function release(): void {
        for (const target of [canvas, backCanvas]) {
            if (target) {
                target.width = target.height = 0;
            }
        }
    }

    function draw(): void {
        const target = canvas && isVisible ? prepare(canvas) : null;

        if (!target) {
            return;
        }

        const { ctx, cssSize } = target;
        const front = cssSize * share;
        const frame = player.frame();
        const seeThrough = activeMode === "see-through";

        ctx.translate(inset(), inset());
        drawCube(ctx, front, current, frame, { seeThrough });
        drawArrows(ctx, front, current, arrows, { size: cubeSize, alpha: arrowAlpha(), seeThrough });
        outlineStickers(ctx, front, current, cubeSize, outlinedOn(false));

        if (activeMode === "back") {
            drawBack(frame);
        }
    }

    /** Arrows tell about the start, so they leave with the first move. */
    const arrowAlpha = () => Math.max(0, 1 - player.progress);

    const outlinedOn = (isBack: boolean): number[] => [
        ...(hovered?.isBack === isBack ? hovered.slots : []),
        ...(editor?.held === undefined ? [] : [editor.held]),
    ];

    const frontSize = () => (canvas?.clientWidth ?? 0) * share;
    /** Space above and to the left of the cube. */
    const inset = () => (((canvas?.clientWidth ?? 0) - frontSize()) / 2) * centring.current;

    const oppositeView = (): View => ({
        ...current,
        yaw: current.yaw + 180,
        pitch: -current.pitch,
    });

    function drawBack(frame: ReturnType<CubePlayer["frame"]>): void {
        const target = backCanvas ? prepare(backCanvas) : null;

        if (!target) {
            return;
        }

        const { ctx, cssSize } = target;

        drawCube(ctx, cssSize, oppositeView(), frame);
        drawArrows(ctx, cssSize, oppositeView(), arrows, { size: cubeSize, alpha: arrowAlpha() });
        outlineStickers(ctx, cssSize, oppositeView(), cubeSize, outlinedOn(true));
    }

    /** Sounds halfway through a move, where the layer is fastest, in either direction. */
    function hearTurn(before: number): void {
        if (isHeard && Math.round(before) !== Math.round(player.progress)) {
            playTurn();
        }
    }

    function loop(time: number): void {
        const delta = lastTime ? Math.min(time - lastTime, MAX_FRAME_MS) : 16;

        lastTime = time;
        const before = player.progress;
        const moving = player.tick(delta);

        hearTurn(before);
        revision += 1;
        draw();

        if (moving) {
            frameRequest = requestAnimationFrame(loop);
        } else {
            frameRequest = 0;
            lastTime = 0;
        }
    }

    function request(): void {
        if (!frameRequest) {
            frameRequest = requestAnimationFrame(loop);
        }
    }

    function redraw(): void {
        revision += 1;
        draw();
    }

    // Unlike `reset`, this must not trigger autoplay again. An edited angle is itself the one a
    // reader starts from, so there is no older one to go back to.
    function restart(): void {
        if (editor) {
            spin.stop();

            return seek(0);
        }

        player = createPlayer();
        spin.stop();
        current = homeView();
        redraw();
    }

    function reset(): void {
        restart();
        hasAutoplayed = false;
        maybeAutoplay();
    }

    /** Shows edited colours without rewinding, unless the moves themselves changed. */
    function recolour(): void {
        const { progress } = player;

        player = createPlayer();

        if (alg === playedAlg) {
            player.seek(progress);
        }

        playedAlg = alg;
        redraw();
    }

    function maybeAutoplay(): void {
        if (!autoplay || hasAutoplayed || !isVisible || prefersReducedMotion || !player.length) {
            return;
        }

        hasAutoplayed = true;
        isHeard = false;
        player.play();
        request();
    }

    onMount(() => {
        const observer = new IntersectionObserver(
            ([entry]) => {
                isVisible = Boolean(entry?.isIntersecting);

                if (isVisible) {
                    draw();
                    maybeAutoplay();
                } else {
                    if (player.isPlaying) {
                        player.pause();
                        redraw();
                    }

                    release();
                }
            },
            { rootMargin: "120px" },
        );

        // Drawing resizes the canvas, so it waits a frame to avoid the observer loop warning.
        let resizeFrame = 0;

        const resizer = new ResizeObserver(() => {
            cancelAnimationFrame(resizeFrame);
            resizeFrame = requestAnimationFrame(draw);
        });

        // A printed page holds every cube, also those that were never in sight.
        const print = () => {
            isVisible = true;
            draw();
        };

        addEventListener("beforeprint", print);

        if (root) {
            observer.observe(root);
        }

        if (canvas) {
            resizer.observe(canvas);
        }

        return () => {
            removeEventListener("beforeprint", print);
            observer.disconnect();
            resizer.disconnect();
            spin.stop();
            cancelAnimationFrame(frameRequest);
            cancelAnimationFrame(resizeFrame);
        };
    });

    $effect(() => {
        void [alg, initial, faded, view];
        untrack(editor ? recolour : reset);
    });

    $effect(() => {
        const next = camera;

        if (!next) {
            return;
        }

        untrack(() => {
            // The cube turns on in fractions of the degrees it reports, unless the angle came from elsewhere.
            if (!isSameView(next, rounded(current))) {
                spin.stop();
                current = { ...next };
            }

            draw();
        });
    });

    $effect(() => {
        if (centring.target !== middle()) {
            void centring.set(middle());
        }
    });

    $effect(() => {
        void [activeMode, arrows, editor?.held, centring.current];
        untrack(draw);
    });

    function takeOver(): void {
        isHeard = true;
        void wakeSound();
    }

    function toggle(): void {
        takeOver();
        player.toggle();
        request();
        redraw();
    }

    function step(direction: 1 | -1): void {
        const before = player.progress;

        takeOver();
        player.step(direction, prefersReducedMotion);
        hearTurn(before);
        request();
        redraw();
    }

    function chooseView(next: ViewMode): void {
        mode = mode === next ? "cube" : next;
    }

    function onPointerDown(event: PointerEvent): void {
        if (!canvas || event.button) {
            return;
        }

        grab.start(event, Boolean(editor));
        canvas.setPointerCapture(event.pointerId);
    }

    function slotUnder(event: PointerEvent, isBack: boolean): number | undefined {
        const target = isBack ? backCanvas : canvas;

        if (!target || player.isAnimating) {
            return undefined;
        }

        const box = target.getBoundingClientRect();
        const start = isBack ? 0 : inset();

        return stickerAt(
            isBack ? oppositeView() : current,
            isBack ? target.clientWidth : frontSize(),
            cubeSize,
            event.clientX - box.left - target.clientLeft - start,
            event.clientY - box.top - target.clientTop - start,
        );
    }

    function pick(slot: number | undefined): void {
        if (slot !== undefined && !player.isAnimating) {
            editor?.onpick(slot, movesDone);
        }
    }

    function hover(event: PointerEvent, isBack = false): void {
        if (!editor || event.pointerType === "touch") {
            return;
        }

        const slot = slotUnder(event, isBack);

        hovered = slot === undefined ? null : { isBack, slots: editor.reach(slot, movesDone) };
        (event.currentTarget as HTMLElement).style.cursor = hovered ? "pointer" : "";
        draw();
    }

    function leave(): void {
        if (!hovered) {
            return;
        }

        hovered = null;
        draw();
    }

    function rotateBy(yaw: number, pitch: number): boolean {
        current.yaw += yaw;
        current.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, current.pitch + pitch));

        if (camera) {
            camera = rounded(current);
        }

        draw();

        return Math.abs(current.pitch) < MAX_PITCH;
    }

    function onPointerMove(event: PointerEvent): void {
        if (!grab.isHeld) {
            return hover(event);
        }

        hovered = null;
        grab.move(event);
    }

    function endDrag(event: PointerEvent): void {
        if (grab.end(event, !prefersReducedMotion)) {
            pick(slotUnder(event, false));
        }
    }

    function onKeydown(event: KeyboardEvent): void {
        const rotation = event.shiftKey ? ROTATE_KEYS[event.key] : undefined;

        if (event.key === " ") {
            event.preventDefault();

            if (hasMoves) {
                toggle();
            }
        } else if (rotation) {
            event.preventDefault();
            rotateBy(...rotation);
        } else if (event.key === "ArrowRight" && hasMoves) {
            step(1);
        } else if (event.key === "ArrowLeft" && hasMoves) {
            step(-1);
        } else if (event.key === "Home") {
            event.preventDefault();

            if (editor) {
                restart();
            } else {
                goHome();
            }
        }
    }
</script>

<div class={["cube-view", size, { still }]} bind:this={root} role="group" aria-label={label}>
    <div class="stage">
        {#if still}
            <!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
            <canvas bind:this={canvas} role="img" aria-label={label}></canvas>
        {:else}
            <!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
            <canvas
                bind:this={canvas}
                tabindex="0"
                role="application"
                aria-label={`${label}. ${t("cubeHelp")}`}
                onpointerdown={onPointerDown}
                onpointermove={onPointerMove}
                onpointerup={endDrag}
                onpointercancel={endDrag}
                onpointerleave={leave}
                ondblclick={editor ? undefined : goHome}
                onkeydown={onKeydown}
            ></canvas>
        {/if}
        {#if hasViews && (!still || activeMode === "back")}
            <canvas
                class={["back", { editable: editor, gone: activeMode !== "back" }]}
                bind:this={backCanvas}
                aria-hidden="true"
                onpointermove={(event) => hover(event, true)}
                onpointerleave={leave}
                onpointerup={(event) => pick(slotUnder(event, true))}
            ></canvas>
        {/if}
        {#if hasViews && !still}
            {#if activeOption}
                <span class="mode-label">{t(activeOption.label)}</span>
            {/if}
            <div class="views" role="group" aria-label={t("views")}>
                {#each VIEW_OPTIONS as option}
                    <button
                        type="button"
                        class={{ on: activeMode === option.mode }}
                        aria-pressed={activeMode === option.mode}
                        aria-label={t(option.label)}
                        data-tip={`${t(option.label)}: ${t(option.hint)}`}
                        onclick={() => chooseView(option.mode)}
                    >
                        <Icon name={option.icon} size={16} />
                    </button>
                {/each}
            </div>
        {/if}
    </div>

    {#if !still}
        <CubeControls
            moves={showMoves ? player.moves : []}
            length={player.length}
            {progress}
            {activeMove}
            {isPlaying}
            {stages}
            ontoggle={toggle}
            onstep={step}
            onrestart={restart}
            onseek={seek}
        />
    {/if}
</div>

<style lang="scss">
    @use "mixins" as *;

    .cube-view {
        display: grid;
        justify-items: center;
        gap: 10px;
        width: 100%;
    }

    .stage {
        position: relative;
        width: 100%;
    }

    .back {
        position: absolute;
        right: 10px;
        bottom: 10px;
        width: 30%;
        aspect-ratio: 1;
        border: 1px solid var(--line);
        border-radius: var(--radius);
        background: var(--surface);
        pointer-events: none;
        transition:
            opacity 0.18s var(--ease),
            visibility 0.18s;

        &.editable {
            cursor: default;
            pointer-events: auto;
        }

        &.gone {
            opacity: 0;
            visibility: hidden;
            pointer-events: none;
        }
    }

    // An inline canvas leaves a baseline gap that pushes the corner inset against the card's edge.
    canvas {
        display: block;
        width: 100%;
        aspect-ratio: 1;
        border-radius: var(--radius-lg);
        background: var(--stage);
        outline-offset: 2px;
        cursor: grab;
        touch-action: pan-y;
    }

    .views {
        position: absolute;
        top: 10px;
        right: 10px;
        display: grid;
        gap: 4px;

        // The larger buttons would touch the corner of a cube in the middle.
        @include touch {
            top: 6px;
            right: 6px;
        }

        button {
            display: grid;
            place-items: center;
            width: 30px;
            height: 30px;
            border: 1px solid var(--line);
            border-radius: var(--radius-small);
            background: color-mix(in srgb, var(--surface) 82%, transparent);
            color: var(--muted);
            cursor: pointer;

            @include pressable;

            &.on {
                border-color: var(--ink);
                background: var(--ink);
                color: var(--bg);
            }

            @include hover-capable {
                &:not(.on):hover {
                    background: var(--wash);
                    color: var(--ink);
                }
            }

            @include touch {
                width: 44px;
                height: 44px;
            }
        }
    }

    .mode-label {
        position: absolute;
        top: 12px;
        left: 14px;
        max-width: calc(100% - 64px);
        overflow: hidden;
        color: var(--muted);
        font-size: var(--size-tiny);
        text-overflow: ellipsis;
        white-space: nowrap;
        pointer-events: none;
    }

    canvas:active {
        cursor: grabbing;
    }

    .still canvas {
        cursor: default;
        touch-action: auto;
    }

    .hero canvas {
        background: transparent;
    }

    .hero {
        max-width: 520px;
    }
</style>
