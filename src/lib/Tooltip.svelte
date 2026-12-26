<script lang="ts">
    import { tick } from "svelte";

    /** Pause before a name shows, so a pointer that passes by brings up none. */
    const PAUSE = 400;
    /** Time after a name in which the one beside it shows without a pause. */
    const WARM = 300;
    const GAP = 6;

    let tip = $state<HTMLDivElement>();
    let text = $state("");
    let target: Element | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let leftAt = -Infinity;

    const namedAt = ({ target: at }: Event): Element | undefined =>
        (at instanceof Element && at.closest("[data-tip]")) || undefined;

    async function show(next: Element): Promise<void> {
        clearTimeout(timer);
        target = next;
        text = next.getAttribute("data-tip") ?? "";
        await tick();

        if (!tip || !text || target !== next || !next.isConnected) {
            return;
        }

        tip.togglePopover(true);
        place();
    }

    function place(): void {
        if (!tip?.matches(":popover-open") || !target) {
            return;
        }

        const { left, top, bottom, width } = target.getBoundingClientRect();
        const { offsetWidth, offsetHeight } = tip;
        const isBelow = bottom + 2 * GAP + offsetHeight <= innerHeight;
        const middle = left + width / 2 - offsetWidth / 2;

        tip.style.left = `${Math.max(GAP, Math.min(middle, innerWidth - offsetWidth - GAP))}px`;
        tip.style.top = `${isBelow ? bottom + GAP : top - offsetHeight - GAP}px`;
    }

    function hide(): void {
        clearTimeout(timer);

        if (tip?.matches(":popover-open")) {
            tip.hidePopover();
            leftAt = performance.now();
        }
    }

    function onPointerOver(event: PointerEvent): void {
        const next = namedAt(event);

        if (event.pointerType !== "mouse" || next === target) {
            return;
        }

        hide();
        target = next;

        if (next) {
            const isWarm = performance.now() - leftAt < WARM;

            timer = setTimeout(() => void show(next), isWarm ? 0 : PAUSE);
        }
    }

    function onFocusIn(event: FocusEvent): void {
        const next = namedAt(event);

        if (next && next === event.target && next.matches(":focus-visible")) {
            void show(next);
        }
    }

    /** A finger cannot hover, so a tap names what does nothing else. */
    function onPointerUp(event: PointerEvent): void {
        const next = namedAt(event);

        if (event.pointerType === "touch" && next && !next.closest("a, button, label")) {
            void show(next);
        }
    }

    // Avoids `svelte:window` because Bun's dev server leaves its window target undefined.
    $effect(() => {
        const listeners = new AbortController();
        const options = { signal: listeners.signal, capture: true };

        addEventListener("pointerover", onPointerOver, options);
        addEventListener("pointerup", onPointerUp, options);
        addEventListener("focusin", onFocusIn, options);

        // Focusing a button may scroll it into view, so its name follows it instead of going away.
        addEventListener("scroll", place, options);

        for (const type of ["pointerdown", "keydown", "focusout"]) {
            addEventListener(type, hide, options);
        }

        return () => {
            listeners.abort();
            clearTimeout(timer);
        };
    });
</script>

<!-- Hidden from screen readers, which already read the name on the button itself. -->
<div class="tip" popover="manual" aria-hidden="true" bind:this={tip}>{text}</div>

<style lang="scss">
    @use "mixins" as *;

    $folded: scale(0.97);

    .tip {
        position: fixed;
        inset: auto;
        width: max-content;
        max-width: min(280px, calc(100vw - 12px));
        margin: 0;
        padding: 5px 9px;
        border: 0;
        border-radius: var(--radius-small);
        background: var(--ink);
        color: var(--bg);
        font-size: var(--size-small);
        line-height: 1.4;

        @include away($folded, 2px);

        &:popover-open {
            @include here;
            pointer-events: none;
        }

        @starting-style {
            &:popover-open {
                opacity: 0;
                transform: $folded;
                filter: blur(2px);
            }
        }
    }
</style>
