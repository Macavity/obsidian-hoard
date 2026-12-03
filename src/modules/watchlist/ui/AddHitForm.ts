// Step 2 of the add dialog for the watchlist: asks the sources about the picked hit, then shows the add form
// prefilled with what they know. An entry by hand gets the blank form with its type preset.

import { detailsOf, hitOf } from "../../../shared/api/fields";
import type { LookupResult } from "../../../shared/api/lookup";
import type { MediaDetails, MediaHit, MediaKind } from "../../../shared/api/mediaTypes";
import type { AddFormHandle } from "../../add/exports";
import type { WatchType } from "../domain/model";
import type { EntryDraft } from "../domain/newEntry";
import { type AddFormOptions, type AddPrefill, mountAddForm } from "./AddForm";
import { mountFetchedForm } from "../../../design-system/FetchedForm";

const TYPE_OF_KIND: Record<MediaKind, WatchType> = { movie: "Movie", series: "Series", anime: "Anime" };

/** The form's settings and lookups; prefill and saving come from the hit form. */
export type HitFormBase = Omit<AddFormOptions, "prefill" | "onAdd">;

/** Creates the entry; `fetched` is the sources' answer, null when the form started from the hit alone or by hand. */
export type HitFormSave = (draft: EntryDraft, fetched: MediaDetails | null) => Promise<void>;

/** What the hit itself carries: its title, cover and ids. The form starts from this when the details are missing. */
function detailsOfHit(kind: MediaKind, hit: MediaHit): MediaDetails {
    const { imdbId, tmdbId, malId, title, posterUrl } = hit;
    return detailsOf(hitOf("unknown", kind, { imdbId, tmdbId, malId, title, posterUrl }), {});
}

/** Where step 2 starts: the kind, the picked hit (null for an entry by hand), whether the library holds it, the search text. */
export interface HitFormStart {
    kind: MediaKind;
    hit: MediaHit | null;
    inLibrary: boolean;
    query: string;
}

/**
 * Mounts step 2 into `host`. With a hit, `details` is the one request for it: until it answers a loading line shows;
 * an answer that is not found or fails falls back to what the hit carries. Without a hit the title is the search text.
 */
export function mountHitForm(
    host: HTMLElement,
    start: HitFormStart,
    details: Promise<LookupResult<MediaDetails>> | null,
    base: HitFormBase,
    save: HitFormSave,
): AddFormHandle {
    const { hit, kind } = start;
    const type = TYPE_OF_KIND[kind];
    const prefillOf = (fetched: MediaDetails | null): AddPrefill => {
        if (!hit || !details) return { type, name: start.query };
        const shown = fetched ?? detailsOfHit(kind, hit);
        return { type, name: shown.title || hit.title, details: shown };
    };
    return mountFetchedForm(host, hit ? details : null, start.inLibrary, (fetched) =>
        mountAddForm(host, { ...base, prefill: prefillOf(fetched), onAdd: (draft) => save(draft, fetched) }),
    );
}
