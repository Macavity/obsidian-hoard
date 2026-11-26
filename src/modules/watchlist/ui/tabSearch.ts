// The tab's search over the entries, with the names each entry shows.

import type { SearchHelpField } from "../../../design-system/SearchHelpModal";
import { searchItems } from "../../../shared/listing/search";
import { type EntryCredits, searchFields } from "../domain/listSearch";
import type { WatchEntry } from "../domain/model";

/** Each entry's names once per search, though several fields ask for them. */
function memo(credits: (e: WatchEntry) => EntryCredits): (e: WatchEntry) => EntryCredits {
    const seen = new Map<string, EntryCredits>();
    return (e) => {
        let names = seen.get(e.id);
        if (!names) {
            names = credits(e);
            seen.set(e.id, names);
        }
        return names;
    };
}

/** The ids matching `query`, or null while the search is empty. */
export function matchedIds(entries: readonly WatchEntry[], query: string, credits: (e: WatchEntry) => EntryCredits): Set<string> | null {
    if (!query.trim()) return null;
    return searchItems(entries, { id: (e) => e.id, fields: searchFields(memo(credits)) }, query);
}

/** The searched fields as the help dialog lists them. */
export function searchHelpFields(credits: (e: WatchEntry) => EntryCredits): SearchHelpField[] {
    return searchFields(credits).map((f) => ({ name: f.name, text: f.text !== undefined, number: f.number !== undefined }));
}
