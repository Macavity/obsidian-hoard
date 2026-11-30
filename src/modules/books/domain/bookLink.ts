/** What a pasted book link or ISBN points at. Read by pattern only, no request is made. */
export type BookLink = { kind: "work"; id: string } | { kind: "isbn"; isbn: string } | { kind: "edition" };

/** Longer input is no link or ISBN; it also bounds the work the parsing does. */
const MAX_LENGTH = 300;
const HOSTS = new Set(["openlibrary.org", "www.openlibrary.org"]);
const WORK_PATH = /^\/works\/(OL\d+W)(?:\/|$)/i;
const EDITION_PATH = /^\/books\/OL\d+M(?:\/|$)/i;

function isIsbn13(digits: string): boolean {
    let sum = 0;
    for (let i = 0; i < 13; i++) sum += Number(digits[i]) * (i % 2 === 0 ? 1 : 3);
    return sum % 10 === 0;
}

function isIsbn10(chars: string): boolean {
    let sum = 0;
    for (let i = 0; i < 10; i++) sum += (chars[i] === "X" ? 10 : Number(chars[i])) * (10 - i);
    return sum % 11 === 0;
}

/** The ISBN-10 or ISBN-13 in the text (hyphens and spaces allowed), digits with an uppercase X kept; null if the check digit fails. */
function parseIsbn(text: string): string | null {
    const compact = text
        .replace(/^isbn(?:-1[03])?:?\s*/i, "")
        .replace(/[\s-]/g, "")
        .toUpperCase();
    if (/^\d{13}$/.test(compact)) return isIsbn13(compact) ? compact : null;
    if (/^\d{9}[\dX]$/.test(compact)) return isIsbn10(compact) ? compact : null;
    return null;
}

function parseOpenLibraryUrl(text: string): BookLink | null {
    let url: URL;
    try {
        url = new URL(/^https?:\/\//i.test(text) ? text : /^(?:www\.)?openlibrary\.org\//i.test(text) ? `https://${text}` : "");
    } catch {
        return null;
    }
    if (!HOSTS.has(url.hostname) || url.username !== "" || url.password !== "" || url.port !== "") return null;
    const work = WORK_PATH.exec(url.pathname)?.[1];
    if (work) return { kind: "work", id: work.toUpperCase() };
    return EDITION_PATH.test(url.pathname) ? { kind: "edition" } : null;
}

/**
 * The Open Library work, edition or ISBN the text points at; null for anything else (other hosts, a failed check
 * digit). An edition link names no work, so it needs a request to resolve.
 */
export function parseBookLink(text: string): BookLink | null {
    const trimmed = text.trim();
    if (trimmed === "" || trimmed.length > MAX_LENGTH) return null;
    const isbn = parseIsbn(trimmed);
    return isbn ? { kind: "isbn", isbn } : parseOpenLibraryUrl(trimmed);
}
