// The book form: adds a book by hand (step 2 of the add dialog) and edits one. The reading form of the design system
// with pages and ISBN as the books' own fields; an edit also shows the Open Library id.

import { numberField, textField } from "../../../design-system/FormRows";
import type { FormHandle } from "../../../design-system/FormShell";
import { mountReadingForm, type ReadingFormOptions } from "../../../design-system/ReadingForm";
import { t } from "../../../shared/i18n";
import type { ReadonlySettings } from "../../settings/exports";
import { parseBookLink } from "../domain/bookLink";
import type { BookDraft } from "../domain/newBook";
import { WORK_ID } from "../domain/sourceKey";
import { bookStatuses } from "./statuses";

/** The settings the book form reads. */
export type BookFormSettings = Pick<ReadonlySettings, "ratingTiers" | "halfStarRatings" | "dateFormat" | "readPlatforms">;

export type BookFormOptions = ReadingFormOptions<BookDraft>;

/**
 * The ISBN as it is saved (digits, no hyphens or spaces): '' for none, null for text that is no valid ISBN. Only a
 * parsed ISBN is ever kept, so the note never holds text a link could be built from.
 */
function cleanIsbn(text: string): string | null {
    if (text.trim() === "") return "";
    const link = parseBookLink(text);
    return link?.kind === "isbn" ? link.isbn : null;
}

/** The Open Library work id as it is saved: '' for none, null for text that is no work id or work link. */
function cleanWorkId(text: string): string | null {
    const trimmed = text.trim();
    if (trimmed === "") return "";
    const link = parseBookLink(trimmed);
    if (link?.kind === "work") return link.id;
    return WORK_ID.test(trimmed.toUpperCase()) ? trimmed.toUpperCase() : null;
}

/** What the form opened with: an invalid value the note already held is kept as is, only a changed one is checked. */
interface Opened {
    isbn: string;
    openLibraryId: string;
}

/** The page counters and the ISBN; returns the submit check, which keeps an invalid ISBN or id out with a hint under it. */
function renderBookData(form: HTMLElement, v: BookDraft, opened: Opened, idHint: HTMLElement, changed: () => void): (v: BookDraft) => BookDraft | null {
    numberField(form, { label: t("books.form.pagesRead"), value: v.pagesRead, placeholder: "0", onInput: (n) => { v.pagesRead = n; } });
    numberField(form, { label: t("books.form.totalPages"), desc: t("books.detail.pages.totalHint"), value: v.totalPages, placeholder: "0", onInput: (n) => { v.totalPages = n; changed(); } });
    const hint = createDiv({ cls: "hoard-form__warning" });
    const isbn = textField(form, {
        label: t("books.form.isbn"),
        value: v.isbn,
        placeholder: "978…",
        onInput: (text) => {
            v.isbn = text;
            hint.setText("");
        },
    });
    isbn.closest(".hoard-form__row")?.after(hint);
    return (draft) => {
        const clean = draft.isbn === opened.isbn ? draft.isbn : cleanIsbn(draft.isbn);
        if (clean === null) hint.setText(t("books.form.isbnInvalid"));
        const id = draft.openLibraryId === opened.openLibraryId ? draft.openLibraryId : cleanWorkId(draft.openLibraryId);
        if (id === null) idHint.setText(t("books.form.openLibraryIdInvalid"));
        return clean === null || id === null ? null : { ...draft, isbn: clean, openLibraryId: id };
    };
}

/**
 * Mounts the book form into `host`. An ISBN must pass its check digit (an invalid one shows a hint and nothing is
 * saved); see `mountReadingForm` for the rest.
 */
export function mountBookForm(host: HTMLElement, opts: BookFormOptions): FormHandle {
    const opened: Opened = { isbn: opts.initial.isbn, openLibraryId: opts.initial.openLibraryId };
    const idHint = createDiv({ cls: "hoard-form__warning" });
    return mountReadingForm(host, opts, {
        statuses: bookStatuses,
        author: { label: t("books.form.author"), placeholder: t("books.form.authorPlaceholder") },
        lock: { label: t("books.form.totalsLocked"), desc: t("books.form.totalsLockedHelp") },
        fields: (form, v, changed) => renderBookData(form, v, opened, idHint, changed),
        sourceIds: (form, v) => {
            const input = textField(form, {
                label: t("books.form.openLibraryId"),
                value: v.openLibraryId,
                placeholder: "OL…W",
                onInput: (id) => {
                    v.openLibraryId = id.trim();
                    idHint.setText("");
                },
            });
            input.closest(".hoard-form__row")?.after(idHint);
        },
    });
}
