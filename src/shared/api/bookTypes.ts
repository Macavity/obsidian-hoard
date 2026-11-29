/** What Open Library says about a book. Empty means `''`, `0` or `[]`. */

/** A search hit: one Open Library work. */
export interface BookHit {
    /** Work id, `OL…W`. */
    openLibraryId: string;
    title: string;
    authors: string[];
    /** First publish year as text, '' if unknown. */
    year: string;
    coverUrl: string;
    /** The ISBNs of every edition of the work, digits only. */
    isbns: string[];
    /** Median page count across the editions, 0 if unknown. */
    pages: number;
}

export interface BookDetails extends BookHit {
    /** Link to the work on Open Library. */
    url: string;
}
