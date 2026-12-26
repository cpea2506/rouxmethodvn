import type { CubeSize } from "../cube/model.ts";
import { parseAlg } from "../cube/notation.ts";

interface ParsedAlgText {
    alg: string;
    tags: string[];
}

// Case tag, which the source writes both as `/COLL` and `/ COLL`.
const TAG = /\/\s*[A-Za-z]+/g;
// Trailing note naming the case this one reduces to, which is not part of the moves.
const REDUCTION = /\s*(?:->|→)\s*\S+\s*$/;
// Spoken remark in parentheses, which unlike a move such as `(U')` has words in it.
const REMARK = /\s*\((?=[^()]*\p{L}{3})[^()]*\)\s*$/u;
// Trailing ellipsis that only says the sequence goes on.
const ELLIPSIS = /\s*(?:\.{3}|…)\s*$/;

/** Returns the moves a cube plays, which are the first way to solve it or every step in order. */
export const playedAlg = (algs: readonly { alg: string }[], isStepped = false): string =>
    isStepped ? algs.map(({ alg }) => alg).join(" ") : (algs[0]?.alg ?? "");

/**
 * Recognises a line of moves as written on the source site, or returns `null` for prose.
 * A leading `(U')` stays a move because the diagram shows the case before it.
 */
export function parseAlgText(raw: string, size: CubeSize = 3): ParsedAlgText | null {
    const tags = [...raw.matchAll(TAG)].map((match) => match[0].slice(1).trim());

    const alg = raw
        .replace(/[’‘]/g, "'")
        .replace(REMARK, "")
        .replace(ELLIPSIS, "")
        .replace(REDUCTION, "")
        .replace(TAG, "")
        .replace(/(\d)'/g, "$1")
        .replace(/\s+/g, " ")
        .trim();

    if (!alg || alg.length > 160) {
        return null;
    }

    try {
        const moves = parseAlg(alg, size);

        return moves.length ? { alg, tags } : null;
    } catch {
        return null;
    }
}
