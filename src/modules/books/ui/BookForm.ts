// The book form: adds a book by hand (step 2 of the add dialog) and edits one. Title, author, category, platform, status,
// rating, pages, ISBN, cover, link and dates; an edit also shows the Open Library id.

import { Notice } from "obsidian";
import { chipsField } from "../../../design-system/ChipsInput";
import type { DatePickerHandle } from "../../../design-system/DatePicker";
import { dateField, ratingField } from "../../../design-system/FormFields";
import { type ChoiceOption, choiceField, numberField, textField } from "../../../design-system/FormRows";
import { platformField } from "../../../design-system/PlatformField";
import { type FormHandle, formRoot, submitSection } from "../../../design-system/FormShell";
import { t } from "../../../shared/i18n";
import { labelFor } from "../../../shared/i18n/labels";
import type { ReadonlySettings } from "../../settings/exports";
import { parseBookLink } from "../domain/bookLink";
import { PICKABLE_BOOK_STATUSES } from "../domain/model";
import type { BookDraft } from "../domain/newBook";

/** The settings the book form reads. */
export type BookFormSettings = Pick<ReadonlySettings, "ratingTiers" | "halfStarRatings" | "dateFormat" | "readPlatforms">;

export interface BookFormOptions {
    settings: BookFormSettings;
    phone: boolean;
    /** Adding: Back of the dialog leaves, the Open Library id stays out. Editing: a Cancel button and the id. */
    purpose: "add" | "edit";
    /** The values the fields start with; an edit hands on the whole draft, changed or not. */
    initial: BookDraft;
    /** True when another entry already has this name, ignoring case. */
    nameTaken(name: string): boolean;
    /** The categories and the authors the books use, offered while typing one. */
    categories: () => readonly string[];
    authors: () => readonly string[];
    /** Saves the draft; the form stays usable when it throws. */
    onSubmit: (draft: BookDraft) => Promise<void>;
    onCancel?: () => void;
}

/** The picks, with the status the entry has when it is not one: To be released and an unknown status survive a save. */
function statusOptions(current: string): ChoiceOption[] {
    const known: readonly string[] = PICKABLE_BOOK_STATUSES;
    const values = known.includes(current) ? known : [...known, current];
    return values.map((value) => ({ value, label: labelFor("comicStatus", value) }));
}

/** Title, author, category, platform, status and rating. */
function renderIdentity(form: HTMLElement, v: BookDraft, opts: BookFormOptions, onName: () => void): void {
    textField(form, {
        label: t("form.title"),
        value: v.name,
        placeholder: t("form.titlePlaceholder"),
        onInput: (name) => {
            v.name = name;
            onName();
        },
    });
    chipsField(form, { label: t("books.form.author"), values: v.author, suggestions: opts.authors, placeholder: t("books.form.authorPlaceholder"), onChange: (values) => { v.author = values; } });
    chipsField(form, { label: t("form.category"), values: v.category, suggestions: opts.categories, placeholder: t("form.categoryPlaceholder"), onChange: (values) => { v.category = values; } });
    platformField(form, { values: v.platform, platforms: opts.settings.readPlatforms, onChange: (values) => { v.platform = values; } });
    choiceField(form, { label: t("add.status"), options: statusOptions(v.status), value: v.status, onChange: (status) => { v.status = status; } });
    ratingField(form, { label: t("add.rating"), value: v.rating, half: opts.settings.halfStarRatings, tiers: opts.settings.ratingTiers, onChange: (rating) => { v.rating = rating; } });
}

/** The page counters and the ISBN; returns the line that says an ISBN is not valid. */
function renderBookData(form: HTMLElement, v: BookDraft): HTMLElement {
    numberField(form, { label: t("books.form.pagesRead"), value: v.pagesRead, placeholder: "0", onInput: (n) => { v.pagesRead = n; } });
    numberField(form, { label: t("books.form.totalPages"), desc: t("books.detail.pages.totalHint"), value: v.totalPages, placeholder: "0", onInput: (n) => { v.totalPages = n; } });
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
    return hint;
}

/** Cover, link, start and release date; returns the date pickers. */
function renderDetails(form: HTMLElement, v: BookDraft, settings: BookFormSettings): DatePickerHandle[] {
    textField(form, { label: t("edit.coverUrl"), desc: t("edit.coverHelp"), value: v.cover, inputType: "url", placeholder: "https://example.com/cover.jpg", onInput: (cover) => { v.cover = cover; } });
    textField(form, { label: t("form.externalLink"), value: v.url, inputType: "url", placeholder: "https://example.com", onInput: (url) => { v.url = url; } });
    const started = dateField(form, { label: t("add.dateStarted"), value: v.dateStarted, format: settings.dateFormat, lenient: false, onChange: (iso) => { v.dateStarted = iso; } });
    const release = dateField(form, { label: t("form.releaseDate"), value: v.releaseDate, format: settings.dateFormat, lenient: true, onChange: (iso) => { v.releaseDate = iso; } });
    return [started, release];
}

/** The texts that differ between adding and editing. */
function textsFor(purpose: BookFormOptions["purpose"]) {
    return purpose === "add"
        ? { submit: t("add.submit"), emptyName: t("add.emptyName"), anyway: (name: string) => t("add.addAnyway", { name }) }
        : { submit: t("edit.saveChanges"), emptyName: t("edit.emptyName"), anyway: (name: string) => t("edit.saveAnyway", { name }) };
}

/**
 * The ISBN as it is saved (digits, no hyphens or spaces): '' for none, null for text that is no valid ISBN. Only a
 * parsed ISBN is ever kept, so the note never holds text a link could be built from.
 */
function cleanIsbn(text: string): string | null {
    if (text.trim() === "") return "";
    const link = parseBookLink(text);
    return link?.kind === "isbn" ? link.isbn : null;
}

/**
 * Mounts the book form into `host`. A title is required, a name another entry has asks once, and an ISBN must pass its
 * check digit (an invalid one shows a hint and nothing is saved). The draft handed to `onSubmit` carries every field, trimmed.
 */
export function mountBookForm(host: HTMLElement, opts: BookFormOptions): FormHandle {
    const v: BookDraft = { ...opts.initial, author: [...opts.initial.author], category: [...opts.initial.category], platform: [...opts.initial.platform] };
    const texts = textsFor(opts.purpose);
    const form = formRoot(host, opts.phone);
    renderIdentity(form, v, opts, () => guard.reset());
    const isbnHint = renderBookData(form, v);
    const dates = renderDetails(form, v, opts.settings);
    if (opts.purpose === "edit") textField(form, { label: t("books.form.openLibraryId"), value: v.openLibraryId, placeholder: "OL…W", onInput: (id) => { v.openLibraryId = id.trim(); } });
    const guard = submitSection(form, {
        submitLabel: texts.submit,
        ...(opts.onCancel ? { onCancel: opts.onCancel } : {}),
        save: async (g, again) => {
            const name = v.name.trim();
            if (!name) {
                new Notice(texts.emptyName);
                return;
            }
            const isbn = cleanIsbn(v.isbn);
            if (isbn === null) {
                isbnHint.setText(t("books.form.isbnInvalid"));
                return;
            }
            if (!g.pass(opts.nameTaken(name), texts.anyway(name), again)) return;
            await opts.onSubmit({ ...v, name, isbn, url: v.url.trim(), cover: v.cover.trim() });
        },
    });
    return {
        destroy: () => {
            for (const d of dates) d.destroy();
            host.empty();
        },
    };
}
