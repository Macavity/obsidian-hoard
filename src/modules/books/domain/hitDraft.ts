import type { BookHit } from "../../../shared/api/bookTypes";
import { authorToSave } from "../../../shared/domain/author";
import { blankDraft, type BookDraft } from "./newBook";
import type { BookSourceData } from "./sourceData";

/** The source's authors: the answer's, else the hit's. */
const sourceAuthors = (data: BookSourceData | null, hit: Pick<BookHit, "authors">): readonly string[] => (data && data.authors.length > 0 ? data.authors : hit.authors);

/**
 * The add form after a picked hit: title and work id from the hit; authors, cover, link and page total
 * from the sources' answer, else from what the hit carries. No release date: the source knows only a year. The ISBN is set only when exactly one is known: a work
 * has many editions, and picking one of them would be a guess. The user can change everything.
 */
export function hitDraft(hit: BookHit, data: BookSourceData | null): BookDraft {
    const isbns = data && data.isbns.length > 0 ? data.isbns : hit.isbns;
    return {
        ...blankDraft(hit.title),
        author: [...sourceAuthors(data, hit)],
        cover: data?.coverUrl || hit.coverUrl,
        url: data?.url ?? "",
        totalPages: data?.pages || hit.pages,
        isbn: isbns.length === 1 ? (isbns[0] ?? "") : "",
        openLibraryId: hit.openLibraryId,
    };
}

/**
 * The draft as it is saved: the author stays out of the note while the form still holds the source's (the answer's,
 * else the hit's when the answer failed); a changed list (an override) is the user's and is kept.
 */
export function withoutSourceAuthor(draft: BookDraft, data: BookSourceData | null, hit: Pick<BookHit, "authors">): BookDraft {
    return authorToSave(draft, sourceAuthors(data, hit));
}
