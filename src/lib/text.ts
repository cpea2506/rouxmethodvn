const VIETNAMESE = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;

export const hasVietnamese = (text: string): boolean => VIETNAMESE.test(text);

/** Tells whether a heading is worth a line in an outline, unlike the one letter names of cases. */
export const isListed = (heading: string): boolean => heading.length > 3;

// Lets "dạ" and "da" match the same search term.
export function normalizeText(text: string): string {
    return text
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d");
}

export const slug = (text: string): string =>
    normalizeText(text)
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 40);
