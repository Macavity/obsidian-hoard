import type { ComicHit } from "../../../shared/api/comicTypes";
import { titleKey } from "../../../shared/domain/titleKey";
import type { ComicEntry } from "./model";
import { comicIdsOf, comicSourceKeys } from "./sourceKey";

/**
 * Whether the comics already hold the hit: by source id first, then by exact normalised title (for comics added by
 * hand). Never fuzzy, so a sequel is not taken for its predecessor.
 */
export function comicInLibrary(entries: readonly ComicEntry[], hit: ComicHit): boolean {
    const hitKeys = new Set(comicSourceKeys(hit));
    const hitTitle = titleKey(hit.title);
    return entries.some((e) => comicSourceKeys(comicIdsOf(e)).some((k) => hitKeys.has(k)) || (hitTitle !== "" && titleKey(e.name) === hitTitle));
}
