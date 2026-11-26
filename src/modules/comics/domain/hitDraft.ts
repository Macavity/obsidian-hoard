import type { ComicHit, SourceKind } from "../../../shared/api/comicTypes";
import { blankDraft, type ComicDraft } from "./newComic";
import type { ComicSourceData } from "./sourceData";
import { categoryForKind } from "./sourceKind";

/**
 * The add form after a picked hit: title and ids from the hit; authors, cover, link, release date, chapter total and
 * the category of the source kind from the sources' answer, else from what the hit carries. Chapter mode; the user
 * can change everything.
 */
export function hitDraft(hit: ComicHit, data: ComicSourceData | null, mapping: Readonly<Record<SourceKind, string>>): ComicDraft {
    return {
        ...blankDraft(hit.title),
        author: [...(data && data.author.length > 0 ? data.author : hit.authors)],
        category: categoryForKind(data?.kind || hit.kind, mapping),
        cover: data?.coverUrl || hit.coverUrl,
        url: data?.url ?? "",
        releaseDate: data?.releaseDate ?? "",
        totalChapters: data?.totalChapters ?? 0,
        malId: hit.malId,
        comicVineId: hit.comicVineId,
        wikidataId: hit.wikidataId,
    };
}
