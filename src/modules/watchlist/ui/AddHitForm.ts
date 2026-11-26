// Step 2 of the add dialog for the watchlist: asks the sources about the picked hit, then shows the add form
// prefilled with what they know. An entry by hand gets the blank form with its type preset.

import { detailsOf, hitOf } from "../../../shared/api/fields";
import type { LookupResult } from "../../../shared/api/lookup";
import type { MediaDetails, MediaKind } from "../../../shared/api/mediaTypes";
import { t } from "../../../shared/i18n";
import type { AddFormContext, AddFormHandle, AddHit } from "../../add/exports";
import { idsOfHitId } from "../domain/hitId";
import type { WatchType } from "../domain/model";
import type { EntryDraft } from "../domain/newEntry";
import { type AddFormOptions, type AddPrefill, mountAddForm } from "./AddForm";
import type { FormHandle } from "../../../design-system/FormShell";

const TYPE_OF_KIND: Record<MediaKind, WatchType> = { movie: "Movie", series: "Series", anime: "Anime" };

/** The form's settings and lookups; prefill and saving come from the hit form. */
export type HitFormBase = Omit<AddFormOptions, "prefill" | "onAdd">;

/** Creates the entry; `fetched` is the sources' answer, null when the form started from the hit alone or by hand. */
export type HitFormSave = (draft: EntryDraft, fetched: MediaDetails | null) => Promise<void>;

/** What the hit itself carries: its title, cover and ids. The form starts from this when the details are missing. */
function detailsOfHit(kind: MediaKind, hit: AddHit): MediaDetails {
    return detailsOf(hitOf("unknown", kind, { ...idsOfHitId(hit.id), title: hit.title, posterUrl: hit.thumbUrl ?? "" }), {});
}

async function settled(details: Promise<LookupResult<MediaDetails>>): Promise<MediaDetails | null> {
    try {
        const result = await details;
        return result.status === "found" ? result.value : null;
    } catch (e) {
        console.error("[Hoard] could not fetch the details of the title", e);
        return null;
    }
}

/**
 * Mounts step 2 into `host`. With a hit, `details` is the one request for it: until it answers a loading line shows;
 * an answer that is not found or fails falls back to what the hit carries. Without a hit the title is the search text.
 */
export function mountHitForm(
    host: HTMLElement,
    ctx: Pick<AddFormContext, "hit" | "query"> & { kind: MediaKind },
    details: Promise<LookupResult<MediaDetails>> | null,
    base: HitFormBase,
    save: HitFormSave,
): AddFormHandle {
    let form: FormHandle | null = null;
    let gone = false;
    const type = TYPE_OF_KIND[ctx.kind];
    const start = (prefill: AddPrefill, fetched: MediaDetails | null): void => {
        if (gone) return;
        host.empty();
        if (ctx.hit?.inLibrary) host.createDiv({ cls: "hoard-add-hint", text: t("add.inLibraryHint") });
        form = mountAddForm(host, { ...base, prefill, onAdd: (draft) => save(draft, fetched) });
    };
    const hit = ctx.hit;
    if (!hit || !details) {
        start({ type, name: ctx.query }, null);
    } else {
        host.createDiv({ text: t("common.loading") });
        void settled(details).then((fetched) => {
            const shown = fetched ?? detailsOfHit(ctx.kind, hit);
            start({ type, name: shown.title || hit.title, details: shown }, fetched);
        });
    }
    return {
        destroy: () => {
            gone = true;
            form?.destroy();
            host.empty();
        },
    };
}
