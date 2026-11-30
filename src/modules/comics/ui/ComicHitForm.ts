// Step 2 of the add dialog for the comics: asks the sources about the picked hit (search hits carry no totals), then
// shows the comic form prefilled with what they know. The source's author is shown there but not saved into the note.

import { mountFetchedForm } from "../../../design-system/FetchedForm";
import type { FormHandle } from "../../../design-system/FormShell";
import type { ComicHit, SourceKind } from "../../../shared/api/comicTypes";
import type { LookupResult } from "../../../shared/api/lookup";
import { hitDraft, withoutSourceAuthor } from "../domain/hitDraft";
import type { ComicDraft } from "../domain/newComic";
import { draftDeviates } from "../domain/totalsLock";
import type { ComicSourceData } from "../domain/sourceData";
import { type ComicFormOptions, mountComicForm } from "./ComicForm";

/** The form's settings and lookups; the start values and saving come from the hit form. */
export type ComicHitFormBase = Omit<ComicFormOptions, "purpose" | "initial" | "onSubmit" | "onCancel">;

/** Creates the comic; `fetched` is the sources' answer, null when the form started from the hit alone. */
export type ComicHitSave = (draft: ComicDraft, fetched: ComicSourceData | null) => Promise<void>;

/**
 * Mounts step 2 for `hit` into `host`: a loading line until `details` answers, then the form; an answer that is not
 * found or fails falls back to what the hit carries. The category comes from the source kind through `mapping`.
 */
export function mountComicHitForm(
    host: HTMLElement,
    hit: { comic: ComicHit; inLibrary: boolean },
    details: Promise<LookupResult<ComicSourceData>>,
    base: ComicHitFormBase & { mapping: Readonly<Record<SourceKind, string>> },
    save: ComicHitSave,
): FormHandle {
    const { mapping, ...form } = base;
    return mountFetchedForm(host, details, hit.inLibrary, (fetched) =>
        mountComicForm(host, {
            ...form,
            purpose: "add",
            initial: hitDraft(hit.comic, fetched, mapping),
            ...(fetched && (fetched.totalVolumes > 0 || fetched.totalChapters > 0) ? { lockRule: (draft: ComicDraft) => draftDeviates(draft, fetched) } : {}),
            onSubmit: (draft) => save(withoutSourceAuthor(draft, fetched, hit.comic), fetched),
        }),
    );
}
