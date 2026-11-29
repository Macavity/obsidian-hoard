import type { App } from "obsidian";
import { EntryEditModal } from "../../../design-system/EntryEditModal";
import type { FormHandle } from "../../../design-system/FormShell";
import { toIsoDate } from "../../../shared/domain/date";
import { usedCategories, usedNames } from "../../../shared/listing/category";
import type { SettingsRead } from "../../settings/exports";
import { applyEdit, changedOnly, draftOf } from "../domain/bookEdit";
import type { BookEntry } from "../domain/model";
import type { BookDraft } from "../domain/newBook";
import type { BooksRead } from "../services/booksReader";
import type { BooksWrite } from "../services/booksWriter";
import { type BookFormSettings, mountBookForm } from "./BookForm";

export type BookEditWrite = Pick<BooksWrite, "save" | "flush" | "nameTaken">;

/** The dialog around the book form. An edit applies only the fields the user changed since the form opened. */
export class BookEditModal extends EntryEditModal<BookEntry, BookDraft> {
    constructor(
        app: App,
        id: string,
        private readonly entries: Pick<BooksRead, "get" | "list">,
        private readonly writer: BookEditWrite,
        private readonly settings: Pick<SettingsRead<BookFormSettings>, "get">,
        private readonly isPhone: () => boolean,
        private readonly today: () => string = () => toIsoDate(new Date()),
    ) {
        super(app, id, entries, writer);
    }

    /** The draft the form opened with; an edit applies only what differs from it. */
    private initial: BookDraft | null = null;

    protected override mount(host: HTMLElement, entry: BookEntry, submit: (draft: BookDraft) => Promise<void>, cancel: () => void): FormHandle {
        const initial = draftOf(entry);
        this.initial = initial;
        return mountBookForm(host, {
            settings: this.settings.get(),
            phone: this.isPhone(),
            purpose: "edit",
            initial,
            nameTaken: (name) => this.writer.nameTaken(name, entry.id),
            categories: () => usedCategories(this.entries.list()),
            authors: () => usedNames(this.entries.list().map((e) => e.author)),
            onSubmit: submit,
            onCancel: cancel,
        });
    }

    protected override apply(before: BookEntry, submitted: BookDraft): Promise<BookEntry | null> {
        return Promise.resolve(applyEdit(before, changedOnly(before, this.initial ?? draftOf(before), submitted), this.today()));
    }
}
