import { parseBookLink } from "./bookLink";
import type { BookEntry } from "./model";

/** A well-formed Open Library work id. */
export const WORK_ID = /^OL\d+W$/;

/** The work id of a book: the id property if it is a well-formed work id, else what a work link in its `url` points at; '' = none. */
export function workIdOf(e: Pick<BookEntry, "openLibraryId" | "url">): string {
    if (WORK_ID.test(e.openLibraryId)) return e.openLibraryId;
    const link = parseBookLink(e.url);
    return link?.kind === "work" ? link.id : "";
}

/** The key a book's source data is cached under, `openlibrary:<work id>`; null without a work id. */
export function bookSourceKey(e: Pick<BookEntry, "openLibraryId" | "url">): string | null {
    const id = workIdOf(e);
    return id ? `openlibrary:${id}` : null;
}

/** The key a book's retry state is kept under: its source key, else `isbn:<isbn>` while it is known only by its ISBN; null = nothing to ask by. */
export function bookCheckKey(e: Pick<BookEntry, "openLibraryId" | "url" | "isbn">): string | null {
    const key = bookSourceKey(e);
    if (key) return key;
    return e.isbn ? `isbn:${e.isbn}` : null;
}
