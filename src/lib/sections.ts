import { shade } from "./content/palette.ts";

/** Returns the main item of the menu that a page belongs to. */
export const sectionOf = (path: string): string => path.split("/")[0] ?? "";

/** Returns how the colour chosen for a section in Studio is drawn, or the colour of the text. */
export const sectionColor = (chosen: string | undefined): string => shade(chosen) ?? "var(--ink)";
