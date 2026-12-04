// The books' finder for the add dialog: searches Open Library and resolves pasted work links and ISBNs. A hit
// carries the book, and for a resolved link the source's answer, so the creator needs no second request.

import { ApiError } from "../../../shared/api/apiError";
import type { BookDetails, BookHit } from "../../../shared/api/bookTypes";
import { t } from "../../../shared/i18n";
import type { AddFinder, AddHit } from "../../add/exports";
import { parseBookLink } from "../domain/bookLink";
import { bookInLibrary } from "../domain/library";
import type { BookSourceData } from "../domain/sourceData";
import type { BookGateway } from "../services/BookGateway";
import type { BooksRead } from "../services/booksReader";

/** What a hit carries to step 2: the hit, and the source's answer when a resolved link brought it already. */
export interface BookPayload {
    hit: BookHit;
    data?: BookSourceData;
}

export interface BooksFinderParts {
    entries: Pick<BooksRead, "list">;
    gateway: Pick<BookGateway, "search" | "resolveLink">;
}

/** The source data of a book's details. */
export const dataOf = (d: BookDetails): BookSourceData => ({ authors: d.authors, year: d.year, coverUrl: d.coverUrl, pages: d.pages, isbns: d.isbns, url: d.url });

/** Authors and year. */
const metaOf = (h: BookHit): string => [h.authors.slice(0, 2).join(", "), h.year].filter((part) => part !== "").join(" · ");

/** An outage always names Open Library: any error that is not already one of its own becomes a network error. */
const outage = (e: unknown): ApiError => (e instanceof ApiError ? e : new ApiError("openlibrary", "network", "Open Library search failed"));

/** The add finder of the books: kind "book". */
export function createBooksAddFinder(parts: BooksFinderParts): AddFinder<BookPayload> {
    const { gateway } = parts;

    const toHit = (h: BookHit, data?: BookSourceData): AddHit<BookPayload> => ({
        kind: "book",
        title: h.title,
        meta: metaOf(h),
        ...(h.coverUrl ? { thumbUrl: h.coverUrl } : {}),
        inLibrary: bookInLibrary(parts.entries.list(), h),
        payload: data ? { hit: h, data } : { hit: h },
    });

    return {
        kinds: ["book"],

        async search(_kind, query) {
            const hits = await gateway.search(query).catch((e: unknown) => {
                throw outage(e);
            });
            return { hits: hits.map((h) => toHit(h)) };
        },

        async resolveUrl(text) {
            if (!parseBookLink(text)) return null;
            const result = await gateway.resolveLink(text);
            if (result.status === "edition") return { message: t("books.addSources.link.edition") };
            if (result.status === "found") return toHit(result.value, dataOf(result.value));
            return { message: t(result.status === "notfound" ? "add.link.notFound" : "add.link.failed") };
        },
    };
}
