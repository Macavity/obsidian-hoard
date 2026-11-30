import type { BookEntry } from "./model";

/** Test builder for book entries; every field has a plain default. */
export function fakeBook(part: Partial<BookEntry> = {}): BookEntry {
    return {
        id: "Books/Dune",
        name: "Dune",
        status: "Plan to read",
        rating: 0,
        dateStarted: "",
        dateFinished: "",
        dateAdded: "",
        dateModified: "",
        releaseDate: "",
        url: "",
        cover: "",
        category: [],
        platform: [],
        favorite: false,
        dateFavorited: "",
        history: [],
        author: [],
        isbn: "",
        openLibraryId: "",
        pagesRead: 0,
        totalPages: 0,
        totalsLocked: false,
        lastRead: "",
        ...part,
    };
}
