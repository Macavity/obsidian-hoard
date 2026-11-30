// Step 2 of the add dialog for the books: asks Open Library about the picked hit (search hits carry no link), then
// shows the book form prefilled with what it knows. The source's author is shown there but not saved into the note.

import { mountFetchedForm } from "../../../design-system/FetchedForm";
import type { FormHandle } from "../../../design-system/FormShell";
import type { BookHit } from "../../../shared/api/bookTypes";
import type { LookupResult } from "../../../shared/api/lookup";
import { hitDraft, withoutSourceAuthor } from "../domain/hitDraft";
import type { BookDraft } from "../domain/newBook";
import type { BookSourceData } from "../domain/sourceData";
import { draftDeviates } from "../domain/totalsLock";
import { type BookFormOptions, mountBookForm } from "./BookForm";

/** The form's settings and lookups; the start values and saving come from the hit form. */
export type BookHitFormBase = Omit<BookFormOptions, "purpose" | "initial" | "onSubmit" | "onCancel">;

/** Creates the book; `fetched` is the source's answer, null when the form started from the hit alone. */
export type BookHitSave = (draft: BookDraft, fetched: BookSourceData | null) => Promise<void>;

/**
 * Mounts step 2 for `hit` into `host`: a loading line until `details` answers, then the form; an answer that is not
 * found or fails falls back to what the hit carries.
 */
export function mountBookHitForm(
    host: HTMLElement,
    hit: { book: BookHit; inLibrary: boolean },
    details: Promise<LookupResult<BookSourceData>>,
    base: BookHitFormBase,
    save: BookHitSave,
): FormHandle {
    return mountFetchedForm(host, details, hit.inLibrary, (fetched) =>
        mountBookForm(host, {
            ...base,
            purpose: "add",
            initial: hitDraft(hit.book, fetched),
            ...(fetched && fetched.pages > 0 ? { lockRule: (draft: BookDraft) => draftDeviates(draft, fetched) } : {}),
            onSubmit: (draft) => save(withoutSourceAuthor(draft, fetched, hit.book), fetched),
        }),
    );
}
