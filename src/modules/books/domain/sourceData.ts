/** What Open Library said about one book, kept in the device cache under its source key, never in the note. */
export interface BookSourceData {
    authors: string[];
    year: string;
    coverUrl: string;
    /** 0 = unknown. */
    pages: number;
    isbns: string[];
    url: string;
}

export function emptyBookSourceData(): BookSourceData {
    return { authors: [], year: "", coverUrl: "", pages: 0, isbns: [], url: "" };
}

/** What has a retry state of its own: the cached details, and the cover, which lives in the note. */
export type BookSourceField = "details" | "cover";
