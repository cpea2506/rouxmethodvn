/** Longest frame counted in full, because a tab that was away must not make the cube jump. */
export const MAX_FRAME_MS = 100;
/** Share of the speed kept each millisecond, as when a page scrolls on after a flick. */
const DECAY = 0.998;
/** Degrees per millisecond below which a flick has come to rest. */
const REST = 0.005;

/** The turn a cube keeps when the hand lets go, so a flick throws it. */
export class Spin {
    private yaw = 0;
    private pitch = 0;
    private frame = 0;

    constructor(
        /** Turns the cube, telling whether it can tilt further. */
        private readonly turn: (yaw: number, pitch: number) => boolean,
    ) {}

    /** Smooths the speed of a turn by hand, or one jittery event would decide how the cube flies. */
    track(yaw: number, pitch: number, elapsed: number): void {
        this.yaw = 0.6 * (yaw / elapsed) + 0.4 * this.yaw;
        this.pitch = 0.6 * (pitch / elapsed) + 0.4 * this.pitch;
    }

    stop(): void {
        cancelAnimationFrame(this.frame);
        this.yaw = 0;
        this.pitch = 0;
    }

    release(): void {
        let last = performance.now();

        const step = (time: number) => {
            const elapsed = Math.min(time - last, MAX_FRAME_MS);
            const decay = DECAY ** elapsed;

            last = time;

            if (!this.turn(this.yaw * elapsed, this.pitch * elapsed)) {
                this.pitch = 0;
            }

            this.yaw *= decay;
            this.pitch *= decay;

            if (Math.hypot(this.yaw, this.pitch) > REST) {
                this.frame = requestAnimationFrame(step);
            }
        };

        this.frame = requestAnimationFrame(step);
    }
}
