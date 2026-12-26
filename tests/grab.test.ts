import { describe, expect, test } from "bun:test";
import { Grab } from "../src/lib/cube/grab.ts";
import type { Spin } from "../src/lib/cube/spin.ts";

function hold({ canClick = true, pointerType = "mouse" } = {}) {
    const turns: [number, number][] = [];
    const calls: string[] = [];

    const spin = {
        stop: () => calls.push("stop"),
        track: () => calls.push("track"),
        release: () => calls.push("release"),
    } as unknown as Spin;

    const grab = new Grab(spin, (yaw, pitch) => turns.push([yaw, pitch]));

    const at = (clientX: number, clientY: number, timeStamp: number, type = "pointermove") => ({
        clientX,
        clientY,
        timeStamp,
        pointerType,
        type,
    });

    grab.start(at(0, 0, 0, "pointerdown"), canClick);

    return { grab, turns, calls, at };
}

describe("holding a cube", () => {
    test("counts a press that hardly moves as a click", () => {
        const { grab, turns, at } = hold();

        grab.move(at(2, 2, 10));

        expect(grab.end(at(2, 2, 20, "pointerup"), true)).toBe(true);
        expect(turns).toEqual([]);
    });

    test("forgives a finger more than a mouse", () => {
        const [mouse, finger] = [hold(), hold({ pointerType: "touch" })];

        mouse.grab.move(mouse.at(7, 0, 10));
        finger.grab.move(finger.at(7, 0, 10));

        expect(mouse.grab.end(mouse.at(7, 0, 20, "pointerup"), true)).toBe(false);
        expect(finger.grab.end(finger.at(7, 0, 20, "pointerup"), true)).toBe(true);
    });

    test("turns the cube without a jump once it is dragged", () => {
        const { grab, turns, at } = hold();

        grab.move(at(20, 0, 10));
        expect(turns).toEqual([]);
        grab.move(at(30, 4, 20));
        expect(turns).toEqual([[5, 2]]);
    });

    test("coasts on after a flick, and not after a pause", () => {
        const [flick, pause] = [hold({ canClick: false }), hold({ canClick: false })];

        flick.grab.move(flick.at(20, 0, 10));
        flick.grab.end(flick.at(20, 0, 20, "pointerup"), true);
        pause.grab.move(pause.at(20, 0, 10));
        pause.grab.end(pause.at(20, 0, 500, "pointerup"), true);

        expect(flick.calls).toContain("release");
        expect(pause.calls).not.toContain("release");
    });

    test("is over when the browser takes the pointer away", () => {
        const { grab, at } = hold();

        expect(grab.end(at(0, 0, 10, "pointercancel"), true)).toBe(false);
        expect(grab.isHeld).toBe(false);
    });
});
