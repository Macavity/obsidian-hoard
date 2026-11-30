import type { App } from "obsidian";
import { ReadingEditModal } from "../../../design-system/ReadingEditModal";
import { toIsoDate } from "../../../shared/domain/date";
import type { SettingsRead } from "../../settings/exports";
import { applyEdit, changedOnly, draftOf } from "../domain/bookEdit";
import type { BookEntry } from "../domain/model";
import type { BookDraft } from "../domain/newBook";
import { editLowersTotal } from "../domain/totalsLock";
import type { BooksRead } from "../services/booksReader";
import type { BooksWrite } from "../services/booksWriter";
import { type BookFormSettings, mountBookForm } from "./BookForm";

export type BookEditWrite = Pick<BooksWrite, "save" | "flush" | "nameTaken">;

/** The dialog around the book form. An edit applies only the fields the user changed since the form opened. */
export class BookEditModal extends ReadingEditModal<BookEntry, BookDraft> {
    constructor(
        app: App,
        id: string,
        entries: Pick<BooksRead, "get" | "list">,
        writer: BookEditWrite,
        settings: Pick<SettingsRead<BookFormSettings>, "get">,
        isPhone: () => boolean,
        private readonly today: () => string = () => toIsoDate(new Date()),
    ) {
        super(app, id, entries, writer, settings, isPhone, { draftOf, mount: mountBookForm, lockRule: editLowersTotal });
    }

    protected override apply(before: BookEntry, submitted: BookDraft): Promise<BookEntry | null> {
        return Promise.resolve(applyEdit(before, changedOnly(before, this.openedDraft(before), submitted), this.today()));
    }
}
