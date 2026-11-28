import type { App } from "obsidian";
import { EntryEditModal } from "../../../design-system/EntryEditModal";
import type { FormHandle } from "../../../design-system/FormShell";
import { toIsoDate } from "../../../shared/domain/date";
import { usedCategories } from "../../../shared/listing/category";
import { type EntryEdit, applyEdit } from "../domain/entryEdit";
import type { ReadonlySettings, SettingsRead } from "../../settings/exports";
import type { WatchEntry } from "../domain/model";
import type { WatchlistRead } from "../services/WatchlistReader";
import type { WatchlistWrite } from "../services/WatchlistWriter";
import { mountEditForm } from "./EditForm";

/** The dialog around the edit form: saves the changed fields, says so and closes (R5); a failed write keeps it open. */
export class EditModal extends EntryEditModal<WatchEntry, EntryEdit> {
    constructor(
        app: App,
        id: string,
        private readonly entries: WatchlistRead,
        private readonly writer: WatchlistWrite,
        private readonly isPhone: () => boolean,
        private readonly settings: Pick<SettingsRead<Pick<ReadonlySettings, "watchPlatforms">>, "get">,
        /** The entry got a new id (new name or type): UI state kept under the old one follows. */
        renamed: (from: string, to: string) => void,
        private readonly today: () => string = () => toIsoDate(new Date()),
    ) {
        super(app, id, entries, writer, renamed);
    }

    protected override mount(host: HTMLElement, entry: WatchEntry, submit: (edit: EntryEdit) => Promise<void>, cancel: () => void): FormHandle {
        return mountEditForm(host, {
            entry,
            phone: this.isPhone(),
            nameTaken: (name) => this.writer.nameTaken(name, entry.id),
            categories: () => usedCategories(this.entries.list()),
            platforms: this.settings.get().watchPlatforms,
            onSave: submit,
            onCancel: cancel,
        });
    }

    protected override apply(before: WatchEntry, edit: EntryEdit): Promise<WatchEntry | null> {
        return Promise.resolve(applyEdit(before, edit, this.today()));
    }
}
