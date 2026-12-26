import type { Spin } from "./spin.ts";

/** Degrees a cube turns for each pixel the pointer moves. */
const DRAG_SPEED = 0.5;
/** A pause this long before release means the user stopped, so the cube must not coast. */
const COAST_IDLE_MS = 80;
/** Pixels a press may move and still be a click, because no hand is perfectly still. */
const CLICK_SLOP = { mouse: 4, touch: 10 };

interface Point {
    x: number;
    y: number;
    time: number;
}

type Pointer = Pick<PointerEvent, "clientX" | "clientY" | "timeStamp" | "pointerType" | "type">;

const pointOf = ({ clientX, clientY, timeStamp }: Pointer): Point => ({ x: clientX, y: clientY, time: timeStamp });

/** Tells a click on a cube from a drag, which turns it and lets it coast on. */
export class Grab {
    private last?: Point;
    private pressed?: Point;

    constructor(
        private readonly spin: Spin,
        private readonly turn: (yaw: number, pitch: number) => void,
    ) {}

    get isHeld(): boolean {
        return Boolean(this.last);
    }

    /** Grabbing a coasting cube stops it where it is, so the hand takes over without a jump. */
    start(event: Pointer, canClick: boolean): void {
        this.spin.stop();
        this.last = pointOf(event);
        this.pressed = canClick ? this.last : undefined;
    }

    move(event: Pointer): void {
        const { last, pressed } = this;
        const point = pointOf(event);

        if (!last) {
            return;
        }

        if (pressed) {
            const slop = event.pointerType === "touch" ? CLICK_SLOP.touch : CLICK_SLOP.mouse;

            if (Math.hypot(point.x - pressed.x, point.y - pressed.y) >= slop) {
                this.pressed = undefined;
                this.last = point;
            }

            return;
        }

        const yaw = (point.x - last.x) * DRAG_SPEED;
        const pitch = (point.y - last.y) * DRAG_SPEED;

        this.spin.track(yaw, pitch, Math.max(point.time - last.time, 1));
        this.turn(yaw, pitch);
        this.last = point;
    }

    /** Lets go, and tells whether it was a click. */
    end(event: Pointer, canCoast: boolean): boolean {
        const isUp = event.type === "pointerup";
        const isClick = isUp && Boolean(this.pressed);
        const isMoving = this.last !== undefined && event.timeStamp - this.last.time < COAST_IDLE_MS;

        if (isUp && isMoving && !this.pressed && canCoast) {
            this.spin.release();
        }

        this.last = undefined;
        this.pressed = undefined;

        return isClick;
    }
}
