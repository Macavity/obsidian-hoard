import type { BookEntry } from "./model";
import { workIdOf } from "./sourceKey";

export interface SourceLink {
    name: "Open Library";
    /** Built here from the id, so always https. */
    url: string;
}

const WORK_ID = /^OL\d+W$/;

/** The link to the book's work on Open Library; none without a work id (or one not of the form OL…W). */
export function sourceLinks(e: Pick<BookEntry, "openLibraryId" | "url">): SourceLink[] {
    const id = workIdOf(e);
    return WORK_ID.test(id) ? [{ name: "Open Library", url: `https://openlibrary.org/works/${id}` }] : [];
}
