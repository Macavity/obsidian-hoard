import type { ComicHit, SourceKind } from "../../../shared/api/comicTypes";
import { authorToSave } from "../../../shared/domain/author";
import { blankDraft, type ComicDraft } from "./newComic";
import type { ComicSourceData } from "./sourceData";
import { categoryForKind } from "./sourceKind";

/** The source's authors: the answer's, else the hit's. */
const sourceAuthors = (data: ComicSourceData | null, hit: Pick<ComicHit, "authors">): readonly string[] => (data && data.author.length > 0 ? data.author : hit.authors);

/**
 * The add form after a picked hit: title and ids from the hit; authors, cover, link, release date, chapter total and
 * the category of the source kind from the sources' answer, else from what the hit carries. Chapter mode; the user
 * can change everything.
 */
export function hitDraft(hit: ComicHit, data: ComicSourceData | null, mapping: Readonly<Record<SourceKind, string>>): ComicDraft {
    return {
        ...blankDraft(hit.title),
        author: [...sourceAuthors(data, hit)],
        category: categoryForKind(data?.kind || hit.kind, mapping),
        cover: data?.coverUrl || hit.coverUrl,
        url: data?.url ?? "",
        releaseDate: data?.releaseDate ?? "",
        totalChapters: data?.totalChapters ?? 0,
        volumeCount: data?.totalVolumes ?? 0,
        malId: hit.malId,
        comicVineId: hit.comicVineId,
        wikidataId: hit.wikidataId,
    };
}

/**
 * The draft as it is saved: the author stays out of the note while the form still holds the source's (the answer's,
 * else the hit's when the answer failed); a changed list (an override) is the user's and is kept.
 */
export function withoutSourceAuthor(draft: ComicDraft, data: ComicSourceData | null, hit: Pick<ComicHit, "authors">): ComicDraft {
    return authorToSave(draft, sourceAuthors(data, hit));
}
