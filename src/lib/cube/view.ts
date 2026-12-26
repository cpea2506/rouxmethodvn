/** Angles in degrees from which a cube is seen. */
export interface View {
    yaw: number;
    pitch: number;
}

/** Seen from the front-left, with red on the left, green in front and white at the bottom. */
export const DEFAULT_VIEW: Readonly<View> = { yaw: 45, pitch: 33.5 };

/** Steepest angle, just before the cube would turn over. */
export const MAX_PITCH = 85;
