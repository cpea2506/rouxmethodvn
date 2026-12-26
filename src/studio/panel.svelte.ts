import { flushSync } from "svelte";

export type Tab = "algorithm" | "display";

/** The open part of the cube panel, which stays the same from one cube to the next. */
export const panel = $state<{ tab: Tab }>({ tab: "algorithm" });

/** Opens the algorithm of the selected cube for typing, and returns its field. */
export function focusAlg(): HTMLTextAreaElement | undefined {
    const field = document.getElementById("alg");

    if (!(field instanceof HTMLTextAreaElement)) {
        return undefined;
    }

    // Drawn at once, since a hidden field cannot take the cursor or the key that is being typed.
    flushSync(() => {
        panel.tab = "algorithm";
    });
    field.focus({ preventScroll: true });

    return field;
}
