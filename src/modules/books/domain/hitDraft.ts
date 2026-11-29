import type { BookHit } from "../../../shared/api/bookTypes";
import { blankDraft, type BookDraft } from "./newBook";
import type { BookSourceData } from "./sourceData";

/**
 * The add form after a picked hit: title and work id from the hit; authors, cover, link and page total
 * from the sources' answer, else from what the hit carries. No release date: the source knows only a year. The ISBN is set only when exactly one is known: a work
 * has many editions, and picking one of them would be a guess. The user can change everything.
 */
export function hitDraft(hit: BookHit, data: BookSourceData | null): BookDraft {
    const isbns = data && data.isbns.length > 0 ? data.isbns : hit.isbns;
    return {
        ...blankDraft(hit.title),
        author: [...(data && data.authors.length > 0 ? data.authors : hit.authors)],
        cover: data?.coverUrl || hit.coverUrl,
        url: data?.url ?? "",
        totalPages: data?.pages || hit.pages,
        isbn: isbns.length === 1 ? (isbns[0] ?? "") : "",
        openLibraryId: hit.openLibraryId,
    };
}

const nameSet = (names: readonly string[]): string => JSON.stringify([...new Set(names.map((n) => n.trim()))].sort());

/**
 * The draft as it is saved: the author stays out of the note while the form still holds the source's (the answer's,
 * else the hit's when the answer failed), which lives in the device cache or comes with the next fetch; a changed list
 * (an override) is the user's and is kept.
 */
export function withoutSourceAuthor(draft: BookDraft, data: BookSourceData | null, hit: Pick<BookHit, "authors">): BookDraft {
    const source = data && data.authors.length > 0 ? data.authors : hit.authors;
    if (source.length === 0 || nameSet(draft.author) !== nameSet(source)) return draft;
    return { ...draft, author: [] };
}
