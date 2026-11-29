import { lookupOfError } from "../../../shared/api/apiError";
import type { BookDetails, BookHit } from "../../../shared/api/bookTypes";
import { createThrottle, type Http } from "../../../shared/api/http";
import { attempt, NOT_FOUND, type LookupResult } from "../../../shared/api/lookup";
import { openLibraryByIsbn, openLibraryWork, searchOpenLibrary } from "../../../shared/api/openLibraryApi";
import { parseBookLink } from "../domain/bookLink";

/** Minimum gap between two Open Library requests: it asks clients without a key to stay at about one per second. */
export const OPEN_LIBRARY_GAP_MS = 1000;

/** Runs one request after the other, spaced; see `createThrottle`. */
export type BookPace = <T>(task: () => Promise<T>) => Promise<T>;

/** What a pasted link or ISBN leads to; `edition`: an edition link, which names no work and is not resolved. */
export type BookLinkResult = LookupResult<BookDetails> | { status: "edition" };

/** The one door to Open Library, the books' only source (no key). Every request goes through the pace. */
export class BookGateway {
    constructor(
        private readonly http: Http,
        private readonly pace: BookPace = createThrottle(OPEN_LIBRARY_GAP_MS),
    ) {}

    /** Works matching the text, best first. Throws when Open Library fails. */
    search(query: string): Promise<BookHit[]> {
        return this.pace(() => searchOpenLibrary(this.http, query));
    }

    /** The work with this id (`OL…W`). */
    details(id: string): Promise<LookupResult<BookDetails>> {
        return attempt(() => this.pace(() => openLibraryWork(this.http, id)), lookupOfError);
    }

    /** The work an ISBN belongs to. */
    resolveIsbn(isbn: string): Promise<LookupResult<BookDetails>> {
        return attempt(() => this.pace(() => openLibraryByIsbn(this.http, isbn)), lookupOfError);
    }

    /** The work a pasted work link or ISBN points at; anything else is not found, without a request. */
    async resolveLink(text: string): Promise<BookLinkResult> {
        const link = parseBookLink(text);
        if (!link) return NOT_FOUND;
        switch (link.kind) {
            case "work":
                return this.details(link.id);
            case "isbn":
                return this.resolveIsbn(link.isbn);
            case "edition":
                return { status: "edition" };
        }
    }
}
