import { type App, Modal, Notice } from "obsidian";
import { toIsoDate } from "../../../shared/domain/date";
import { t } from "../../../shared/i18n";
import { usedCategories } from "../../../shared/listing/category";
import { type EntryEdit, applyEdit } from "../domain/entryEdit";
import type { WatchEntry } from "../domain/model";
import type { WatchlistRead } from "../services/WatchlistReader";
import type { WatchlistWrite } from "../services/WatchlistWriter";
import { mountEditForm } from "./EditForm";
import type { FormHandle } from "./entryFormFields";

/** The dialog around the edit form: saves the changed fields, says so and closes (R5); a failed write keeps it open. */
export class EditModal extends Modal {
    private form: FormHandle | null = null;
    /** The entry as the form opened with it; stands in when the reader drops it meanwhile. */
    private opened: WatchEntry | null = null;

    constructor(
        app: App,
        private readonly id: string,
        private readonly entries: WatchlistRead,
        private readonly writer: WatchlistWrite,
        private readonly isPhone: () => boolean,
        /** The entry got a new id (new name or type): UI state kept under the old one follows. */
        private readonly renamed: (from: string, to: string) => void,
        private readonly today: () => string = () => toIsoDate(new Date()),
    ) {
        super(app);
    }

    override onOpen(): void {
        const entry = this.entries.get(this.id);
        if (!entry) {
            new Notice(t("detail.noteNotFound"));
            this.close();
            return;
        }
        this.opened = entry;
        this.setTitle(t("edit.heading", { title: entry.name }));
        this.form = mountEditForm(this.contentEl, {
            entry,
            phone: this.isPhone(),
            nameTaken: (name) => this.writer.nameTaken(name, this.id),
            categories: () => usedCategories(this.entries.list()),
            onSave: (edit) => this.save(edit),
            onCancel: () => this.close(),
        });
    }

    override onClose(): void {
        this.form?.destroy();
        this.form = null;
    }

    /**
     * Queued episode edits go out first; the edit then applies to the entry as the reader holds it now, or as the
     * form opened with it when the reader dropped it (the writer then reports why it cannot write). Says so and
     * closes only when the note was written.
     */
    private async save(edit: EntryEdit): Promise<void> {
        await this.writer.flush();
        const before = this.entries.get(this.id) ?? this.opened;
        if (!before) return;
        const after = applyEdit(before, edit, this.today());
        const { id, ok } = await this.writer.save(before, after);
        if (!ok) return;
        if (id !== this.id) this.renamed(this.id, id);
        new Notice(t("edit.updated", { name: after.name }));
        this.close();
    }
}
