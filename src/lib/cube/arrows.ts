import { HUES } from "../content/palette.ts";
import type { Arrow } from "../content/types.ts";
import { slotsOf, type CubeSize } from "./model.ts";
import { cameraOf, dot, stickerPlace, sub, toView } from "./renderer.ts";
import type { View } from "./view.ts";

type Point = readonly [x: number, y: number];

/** Thickness of the line, and length of the head, as shares of a sticker's width. */
const LINE_SHARE = 0.13;
const HEAD_SHARE = 0.46;
/** Light rim, which keeps an arrow apart from a sticker of its own colour. */
const RIM_COLOR = "#ffffff";

function strokeArrow(ctx: CanvasRenderingContext2D, [x1, y1]: Point, [x2, y2]: Point, sticker: number, color: string) {
    const length = Math.hypot(x2 - x1, y2 - y1);

    if (!length) {
        return;
    }

    const [dx, dy] = [(x2 - x1) / length, (y2 - y1) / length];
    const head = Math.min(sticker * HEAD_SHARE, length * 0.6);
    const width = Math.max(1.5, sticker * LINE_SHARE);
    const [neckX, neckY] = [x2 - dx * head, y2 - dy * head];

    const trace = () => {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(neckX, neckY);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(neckX - dy * head * 0.55, neckY + dx * head * 0.55);
        ctx.lineTo(neckX + dy * head * 0.55, neckY - dx * head * 0.55);
        ctx.closePath();
        ctx.fill();
    };

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = ctx.fillStyle = RIM_COLOR;
    ctx.lineWidth = width * 2.2;
    trace();
    ctx.lineWidth = width * 1.2;
    ctx.stroke();

    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = width;
    trace();
}

function strokeAll(
    ctx: CanvasRenderingContext2D,
    arrows: readonly Arrow[],
    pointOf: (slot: number) => Point | undefined,
    sticker: number,
    alpha: number,
): void {
    ctx.globalAlpha = alpha;

    for (const { from, to, hue } of arrows) {
        const [start, end] = [pointOf(from), pointOf(to)];

        if (start && end) {
            strokeArrow(ctx, start, end, sticker, HUES[hue]);
        }
    }

    ctx.globalAlpha = 1;
}

interface ArrowOptions {
    size: CubeSize;
    alpha: number;
    /** Also draws arrows to stickers on the far side. */
    seeThrough?: boolean;
}

/** Draws arrows over a cube that rests at its start, where both of their stickers show. */
export function drawArrows(
    ctx: CanvasRenderingContext2D,
    cssSize: number,
    view: View,
    arrows: readonly Arrow[],
    { size, alpha, seeThrough = false }: ArrowOptions,
): void {
    const { position: camera, project, unit } = cameraOf(cssSize);

    const pointOf = (slot: number): Point | undefined => {
        const { position, normal } = slotsOf(size)[slot] ?? {};

        if (!position || !normal) {
            return undefined;
        }

        const placed = toView(stickerPlace(position, normal, size).centre, view);
        const isFacing = dot(toView(normal, view), sub(camera, placed)) > 0;

        return isFacing || seeThrough ? project(placed) : undefined;
    };

    const sticker = 2 * stickerPlace([0, 0, 0], [0, 0, 0], size).half * unit;

    strokeAll(ctx, arrows, pointOf, sticker, alpha);
}
