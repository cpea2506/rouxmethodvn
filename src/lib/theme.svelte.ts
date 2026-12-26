import { readSaved, save } from "./storage.ts";

type ThemeMode = "auto" | "light" | "dark";

const STORAGE_KEY = "theme";
const ORDER: ThemeMode[] = ["auto", "light", "dark"];

function stored(): ThemeMode {
    const value = readSaved(STORAGE_KEY);

    return value === "light" || value === "dark" ? value : "auto";
}

function apply(mode: ThemeMode): void {
    if (mode === "auto") {
        document.documentElement.removeAttribute("data-theme");
    } else {
        document.documentElement.dataset.theme = mode;
    }
}

export const theme = $state<{ mode: ThemeMode }>({ mode: stored() });

export function cycleTheme(): void {
    const next = ORDER[(ORDER.indexOf(theme.mode) + 1) % ORDER.length] ?? "auto";

    theme.mode = next;
    save(STORAGE_KEY, next);
    apply(next);
}
