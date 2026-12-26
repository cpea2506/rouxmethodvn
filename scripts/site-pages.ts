import { readFileSync } from "node:fs";
import type { PageBundle } from "../src/lib/content/english.ts";
import type { Page, SiteIndex } from "../src/lib/content/types.ts";
import { stemOf } from "./content/english.ts";

const APP = new URL("../src/content/app/", import.meta.url);
const read = <T>(file: string) => JSON.parse(readFileSync(new URL(file, APP), "utf8")) as T;

// The JSON is typed by shape only, so the cast to the page types lives here once.
const { order, settings } = read<SiteIndex>("index.json");

export { settings };
export const bundles = order.map((path) => read<PageBundle>(`pages/${stemOf(path)}.json`));

export const pages: Record<string, Page> = Object.fromEntries(bundles.map(({ page }) => [page.path, page]));
