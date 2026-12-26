import type { Move } from "./notation.ts";
import {
    isInLayer,
    layersOf,
    rotateAngle,
    sizeOf,
    slotsOf,
    type CubeSize,
    type Face,
    type Facelet,
    type Facelets,
    type Vec3,
} from "./model.ts";
import type { View } from "./view.ts";

export interface Frame {
    state: Facelets;
    /** Stickers to fade so the others stand out, laid out like `state` so they travel with it. */
    faded?: Facelets;
    /** The move being animated and how far it has turned (0..1), if any. */
    move?: Move;
    fraction?: number;
}

// Flat colours taken from the diagrams on the original site.
const STICKER_COLORS: Record<Face, string> = {
    U: "#f5d90a",
    D: "#ffffff",
    L: "#d92f1f",
    R: "#ff8a1c",
    F: "#5fd23a",
    B: "#2f6fdc",
};

export const MASKED_COLOR = "#3a3a3a";
const PLASTIC_COLOR = "#0d0d0d";

/** Share of its cubie that a sticker covers, from the middle to its side. */
const STICKER_SHARE = 0.43;
const STICKER_LIFT = 0.004;
// A faded sticker is darkened, not greyed, because grey would make all colours alike.
const FADE_AMOUNT = 0.62;
/**
 * Camera distance in cube units, the same for every cube. A closer one pinches the far side, and
 * without perspective the far side seems to swell.
 */
const CAMERA_DISTANCE = 24;
/** Every cube is drawn this wide, whatever its size, so they look alike and share their cameras. */
const CUBE_WIDTH = 3;
/** Distance from the cube centre to its farthest corner, in cube units. */
const CORNER_REACH = 2.6;
const FIT_MARGIN = 1.05;
// Perspective enlarges near corners, so they need more room than the cube itself.
const SPAN = 2 * CORNER_REACH * (CAMERA_DISTANCE / (CAMERA_DISTANCE - CORNER_REACH)) * FIT_MARGIN;
const CAMERA: Vec3 = [0, 0, CAMERA_DISTANCE];

const scaled = (v: Vec3, by: number): Vec3 => [v[0] * by, v[1] * by, v[2] * by];

const moved = (v: Vec3, along: Vec3, by: number): Vec3 => [
    v[0] + along[0] * by,
    v[1] + along[1] * by,
    v[2] + along[2] * by,
];

const cubieWidth = (size: CubeSize) => CUBE_WIDTH / size;

/** Returns the middle of a cubie's face, as drawn. */
const faceCentre = (position: Vec3, normal: Vec3, size: CubeSize): Vec3 =>
    scaled(moved(position, normal, 0.5), cubieWidth(size));

/** Returns where a sticker is drawn, which pointing at one shares. */
export const stickerPlace = (position: Vec3, normal: Vec3, size: CubeSize) => ({
    centre: moved(faceCentre(position, normal, size), normal, STICKER_LIFT),
    half: STICKER_SHARE * cubieWidth(size),
});

export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function mixColors(color: string, towards: string, amount: number): string {
    const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);

    const mixed = [0, 1, 2].map((i) => Math.round(channel(color, i) * (1 - amount) + channel(towards, i) * amount));

    return `#${mixed.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

export const stickerColor = (facelet: Facelet, isFaded = false): string => {
    if (!facelet) {
        return MASKED_COLOR;
    }

    const color = STICKER_COLORS[facelet];

    return isFaded ? mixColors(color, PLASTIC_COLOR, FADE_AMOUNT) : color;
};

interface Polygon {
    points: [number, number][];
    depth: number;
    fill: string;
    alpha: number;
    /** Line-only drawing, so a face can be seen through. */
    outline: boolean;
}

interface FaceStyle {
    alpha: number;
    /** Alpha of the face when it points away from the camera, and such faces draw only if set. */
    backAlpha?: number;
    outline?: boolean;
}

const SOLID: FaceStyle = { alpha: 1 };

// See-through style where grey stickers become glass and coloured ones show from both sides.
const GLASS_PLASTIC: FaceStyle = { alpha: 0.5, outline: true };
const GLASS_MASKED: FaceStyle = { alpha: 0.14 };
const GLASS_COLOURED: FaceStyle = { alpha: 1, backAlpha: 0.6 };

interface DrawOptions {
    seeThrough?: boolean;
}

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

export function toView(v: Vec3, view: View): Vec3 {
    return rotateAngle(rotateAngle(v, 1, toRadians(view.yaw)), 0, toRadians(view.pitch));
}

export function faceCorners(center: Vec3, normal: Vec3, half: number): Vec3[] {
    const axes = ([0, 1, 2] as const).filter((a) => normal[a] === 0);
    const [a, b] = axes;

    if (a === undefined || b === undefined) {
        return [];
    }

    return [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
    ].map(([i = 0, j = 0]) => {
        const corner: [number, number, number] = [...center];

        corner[a] += i * half;
        corner[b] += j * half;

        return corner;
    });
}

/** Returns the camera that drawing and pointing share, so a click lands on what is drawn. */
export function cameraOf(cssSize: number) {
    const unit = cssSize / SPAN;

    const project = ([x, y, z]: Vec3): [number, number] => {
        const k = CAMERA_DISTANCE / (CAMERA_DISTANCE - z);

        return [cssSize / 2 + x * unit * k, cssSize / 2 - y * unit * k];
    };

    return { position: CAMERA, project, unit };
}

export function drawCube(
    ctx: CanvasRenderingContext2D,
    cssSize: number,
    view: View,
    frame: Frame,
    { seeThrough = false }: DrawOptions = {},
): void {
    const { position: camera, project } = cameraOf(cssSize);
    const angle = frame.move ? (frame.fraction ?? 0) * frame.move.turns * (Math.PI / 2) : 0;
    const animating = Boolean(frame.move) && angle !== 0;

    const place = (point: Vec3, moving: boolean): Vec3 =>
        toView(moving && frame.move ? rotateAngle(point, frame.move.axis, angle) : point, view);

    const size = sizeOf(frame.state);
    const plasticHalf = cubieWidth(size) / 2;
    const polygons: Polygon[] = [];
    const plasticStyle = seeThrough ? GLASS_PLASTIC : SOLID;

    const pushFace = (
        center: Vec3,
        normal: Vec3,
        half: number,
        offset: number,
        moving: boolean,
        fill: string,
        style: FaceStyle = SOLID,
    ) => {
        const lifted = moved(center, normal, offset);
        const placedNormal = place(normal, moving);
        const placedCenter = place(lifted, moving);
        const facing = dot(placedNormal, sub(camera, placedCenter)) > 0;

        if (!facing && style.backAlpha === undefined) {
            return;
        }

        const points = faceCorners(lifted, normal, half).map((c) => project(place(c, moving)));

        polygons.push({
            points,
            depth: placedCenter[2] + offset * 0.01,
            fill,
            alpha: facing ? style.alpha : (style.backAlpha ?? style.alpha),
            outline: style.outline ?? false,
        });
    };

    // Mid-turn, the cut faces of the moving layer become visible, so every cubie face is needed.
    if (animating) {
        const layers = layersOf(size);

        for (const x of layers) {
            for (const y of layers) {
                for (const z of layers) {
                    const position: Vec3 = [x, y, z];
                    const moving = frame.move ? isInLayer(position, frame.move) : false;

                    for (const axis of [0, 1, 2] as const) {
                        for (const sign of [-1, 1]) {
                            const normal: [number, number, number] = [0, 0, 0];

                            normal[axis] = sign;
                            pushFace(
                                faceCentre(position, normal, size),
                                normal,
                                plasticHalf,
                                0,
                                moving,
                                PLASTIC_COLOR,
                                plasticStyle,
                            );
                        }
                    }
                }
            }
        }
    }

    const { half: stickerHalf } = stickerPlace([0, 0, 0], [0, 0, 0], size);

    slotsOf(size).forEach(({ position, normal }, i) => {
        const moving = frame.move ? isInLayer(position, frame.move) : false;
        const centre = faceCentre(position, normal, size);

        if (!animating) {
            pushFace(centre, normal, plasticHalf, 0, moving, PLASTIC_COLOR, plasticStyle);
        }

        const facelet = frame.state[i] ?? null;
        const color = stickerColor(facelet, Boolean(frame.faded?.[i]));
        const stickerStyle = !seeThrough ? SOLID : facelet ? GLASS_COLOURED : GLASS_MASKED;

        pushFace(centre, normal, stickerHalf, STICKER_LIFT, moving, color, stickerStyle);
    });

    polygons.sort((a, b) => a.depth - b.depth);

    ctx.lineJoin = "round";

    for (const { points, fill, alpha, outline } of polygons) {
        ctx.lineWidth = Math.max(1, cssSize / 220);
        ctx.beginPath();
        points.forEach(([px, py], index) => (index ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
        ctx.closePath();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = fill;
        ctx.strokeStyle = fill;

        if (!outline) {
            ctx.fill();
        }

        ctx.stroke();
    }

    ctx.globalAlpha = 1;
}
