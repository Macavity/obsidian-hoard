import type { BookEntry } from "./model";
import { workIdOf } from "./sourceKey";

export interface SourceLink {
    name: "Open Library";
    /** Built here from the id, so always https. */
    url: string;
}

/** The link to the book's work on Open Library; none without a work id (or one not of the form OL…W). */
export function sourceLinks(e: Pick<BookEntry, "openLibraryId" | "url">): SourceLink[] {
    const id = workIdOf(e);
    return id ? [{ name: "Open Library", url: `https://openlibrary.org/works/${id}` }] : [];
}
