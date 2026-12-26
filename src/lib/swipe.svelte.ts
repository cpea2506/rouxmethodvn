/** Share of the speed kept each millisecond, so a fling projects to its resting point. */
const FLING_DECAY = 0.998;
const LOCK_PX = 10;
const STIFFNESS = 0.55;

/** Resists more the further a surface is pulled past its open edge. */
const rubberband = (overshoot: number, size: number) =>
    (overshoot * size * STIFFNESS) / (size + STIFFNESS * Math.abs(overshoot));

interface Track {
    startX: number;
    startY: number;
    last: number;
    lastTime: number;
    velocity: number;
    /** Where the surface was when it was caught, which is not its open place while it still moves. */
    base: number;
    isLocked: boolean;
}

/** A swipe that takes a surface off the screen, following the finger until it lets go. */
export class Swipe {
    offset = $state(0);
    isDragging = $state(false);
    private track: Track | null = null;

    constructor(
        private readonly axis: "x" | "y",
        /** The way out along the axis, which is 1 for right or down and -1 for left or up. */
        private readonly way: 1 | -1,
        private readonly close: () => void,
    ) {}

    readonly transform = $derived.by(() =>
        this.offset ? `translate${this.axis.toUpperCase()}(${this.offset}px)` : undefined,
    );

    start(event: PointerEvent): void {
        this.track = {
            startX: event.clientX,
            startY: event.clientY,
            last: this.along(event),
            lastTime: event.timeStamp,
            velocity: 0,
            base: 0,
            isLocked: false,
        };
    }

    /** Handles the pointer on the moving surface itself, whose size and place are read from it. */
    move(event: PointerEvent & { currentTarget: HTMLElement }): void {
        const { track, axis } = this;
        const surface = event.currentTarget;

        if (!track) {
            return;
        }

        const dx = event.clientX - track.startX;
        const dy = event.clientY - track.startY;
        const [along, across] = axis === "x" ? [dx, dy] : [dy, dx];

        if (!track.isLocked) {
            // Movement the other way belongs to what is inside, so the first clear direction decides.
            if (Math.abs(across) > LOCK_PX && Math.abs(across) > Math.abs(along)) {
                this.track = null;

                return;
            }

            if (Math.abs(along) < LOCK_PX) {
                return;
            }

            const { m41, m42 } = new DOMMatrixReadOnly(getComputedStyle(surface).transform);

            track.base = axis === "x" ? m41 : m42;
            track.isLocked = true;
            this.isDragging = true;
            surface.setPointerCapture(event.pointerId);
        }

        const elapsed = Math.max(event.timeStamp - track.lastTime, 1);
        const place = this.along(event);

        track.velocity = (0.6 * (place - track.last)) / elapsed + 0.4 * track.velocity;
        track.last = place;
        track.lastTime = event.timeStamp;

        const offset = track.base + along;

        this.offset = offset * this.way > 0 ? offset : rubberband(offset, this.sizeOf(surface));
    }

    end(event: PointerEvent & { currentTarget: HTMLElement }): void {
        const { track } = this;

        this.track = null;
        this.isDragging = false;

        if (!track?.isLocked) {
            return;
        }

        const projected = this.offset + (track.velocity * FLING_DECAY) / (1 - FLING_DECAY);
        const closes = event.type === "pointerup" && projected * this.way > this.sizeOf(event.currentTarget) / 2;

        // The transition then runs from the finger's position, so nothing jumps.
        this.offset = 0;

        if (closes) {
            this.close();
        }
    }

    private along({ clientX, clientY }: PointerEvent): number {
        return this.axis === "x" ? clientX : clientY;
    }

    private sizeOf({ offsetWidth, offsetHeight }: HTMLElement): number {
        return this.axis === "x" ? offsetWidth : offsetHeight;
    }
}
