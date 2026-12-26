import { messages, type MessageKey } from "./messages.ts";
import { readSaved, save } from "./storage.ts";
import { LOCALES, type Locale, type Localized } from "./types.ts";

const STORAGE_KEY = "locale";

const isLocale = (value: string | null): value is Locale => LOCALES.some((l) => l === value);

function detectInitialLocale(): Locale {
    const saved = readSaved(STORAGE_KEY);

    if (isLocale(saved)) {
        return saved;
    }

    // Search engines read as English browsers, but the address of a page is that of its Vietnamese.
    if (/bot|crawl|spider/i.test(navigator.userAgent)) {
        return "vi";
    }

    // The source site is Vietnamese, so Vietnamese wins unless the browser clearly prefers English.
    return navigator.language.toLowerCase().startsWith("en") ? "en" : "vi";
}

export const i18n = $state<{ locale: Locale }>({ locale: detectInitialLocale() });

export function setLocale(locale: Locale): void {
    i18n.locale = locale;
    save(STORAGE_KEY, locale);
    document.documentElement.lang = locale;
}

/** Returns a text in the chosen language, or in Vietnamese while nobody has translated it. */
export const said = (text: Localized<string>): string => text[i18n.locale] || text.vi;

export function t(key: MessageKey, values: Record<string, string | number> = {}): string {
    return messages[i18n.locale][key].replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));
}
