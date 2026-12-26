import { applyMove, applyMoves, sizeOf, solvedFacelets, type Facelets } from "./model.ts";
import { invertAlg, parseAlg, type Move } from "./notation.ts";
import type { Frame } from "./renderer.ts";

const QUARTER_TURN_MS = 520;
const HALF_TURN_MS = 760;

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

interface PlayerOptions {
    alg: string;
    /** Where the cube starts, otherwise the position that `alg` solves. */
    initial?: Facelets;
    /** Sticker positions at the start to fade, which then travel with their pieces. */
    faded?: readonly number[];
}

/** Timeline of one algorithm, pure logic, no DOM, so it can be unit-checked. */
export class CubePlayer {
    readonly moves: Move[];
    readonly states: Facelets[];
    /** Faded stickers at each state, laid out like it. */
    private readonly faded: Facelets[];
    progress = 0;
    isPlaying = false;
    private stopAt: number | null = null;

    constructor({ alg, initial, faded }: PlayerOptions) {
        const start = initial ?? applyMoves(solvedFacelets(), parseAlg(invertAlg(alg)));

        this.moves = parseAlg(alg, sizeOf(start));
        this.states = this.follow(start);

        this.faded = faded?.length ? this.follow(start.map((_, slot) => (faded.includes(slot) ? "U" : null))) : [];
    }

    /** Returns stickers, or marks laid out like them, as they are after each move. */
    private follow(start: Facelets): Facelets[] {
        const states = [start];

        for (const move of this.moves) {
            states.push(applyMove(states.at(-1) ?? start, move));
        }

        return states;
    }

    get length(): number {
        return this.moves.length;
    }

    get isAtEnd(): boolean {
        return this.progress >= this.length;
    }

    get isAnimating(): boolean {
        return this.isPlaying || this.stopAt !== null;
    }

    play(): void {
        if (!this.length) {
            return;
        }

        if (this.isAtEnd) {
            this.progress = 0;
        }

        this.stopAt = null;
        this.isPlaying = true;
    }

    pause(): void {
        this.isPlaying = false;
        // Settle on the nearest whole move so the cube never rests half-turned, without a jump.
        const nearest = Math.round(this.progress);

        this.stopAt = nearest === this.progress ? null : nearest;
    }

    toggle(): void {
        if (this.isPlaying) {
            this.pause();
        } else {
            this.play();
        }
    }

    step(direction: 1 | -1, instant: boolean): void {
        this.isPlaying = false;

        // A quick second press finishes the move under way, or it would ask for the same one again.
        if (this.stopAt !== null && Math.sign(this.stopAt - this.progress) === direction) {
            this.progress = this.stopAt;
        }

        const target = direction === 1 ? Math.floor(this.progress) + 1 : Math.ceil(this.progress) - 1;
        const clamped = Math.min(Math.max(target, 0), this.length);

        if (instant) {
            this.progress = clamped;
            this.stopAt = null;
        } else {
            this.stopAt = clamped;
        }
    }

    seek(progress: number): void {
        this.isPlaying = false;
        this.stopAt = null;
        this.progress = Math.min(Math.max(Math.round(progress), 0), this.length);
    }

    /** Advances time and returns true while something is still moving. */
    tick(deltaMs: number): boolean {
        if (!this.isAnimating) {
            return false;
        }

        const isReversing = this.stopAt !== null && this.stopAt < this.progress;

        // Going backwards undoes the move that was last completed or is partly done.
        const index = isReversing ? Math.ceil(this.progress) - 1 : Math.min(Math.floor(this.progress), this.length - 1);

        const move = this.moves[index];
        const duration = move?.turns === 2 ? HALF_TURN_MS : QUARTER_TURN_MS;

        if (isReversing && this.stopAt !== null) {
            this.progress = Math.max(this.stopAt, this.progress - deltaMs / duration);

            if (this.progress === this.stopAt) {
                this.stopAt = null;
            }

            return this.stopAt !== null;
        }

        this.progress = Math.min(this.length, this.progress + deltaMs / duration);

        if (this.stopAt !== null && this.progress >= this.stopAt) {
            this.progress = this.stopAt;
            this.stopAt = null;
        }

        if (this.isPlaying && this.isAtEnd) {
            this.isPlaying = false;
        }

        return this.isAnimating;
    }

    frame(): Frame {
        const index = Math.min(Math.floor(this.progress), this.length);
        const state = this.states[index] ?? this.states[0] ?? solvedFacelets();
        const faded = this.faded[index];
        const fraction = this.progress - index;
        const move = this.moves[index];

        if (!move || fraction <= 0) {
            return { state, faded };
        }

        return { state, faded, move, fraction: easeInOut(fraction) };
    }
}
