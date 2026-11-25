import { type App, Modal, Notice } from "obsidian";
import type { DeepReadonly } from "../../../shared/domain/deepReadonly";
import { t } from "../../../shared/i18n";
import { type EntryDraft, newEntry } from "../domain/newEntry";
import type { HoardSettings, SettingsRead } from "../../settings/exports";
import type { WatchlistWrite } from "../services/WatchlistWriter";
import { type AddFormSettings, mountAddForm } from "./AddForm";
import type { FormHandle } from "./entryFormFields";

/** The settings adding an entry reads: those of the form and the rules for an entry added as Completed. */
export type AddSettings = AddFormSettings & DeepReadonly<Pick<HoardSettings, "autoCompleteOnLastEpisode" | "setFinishDateAutomatically">>;

/** The dialog around the add form: creates the note, says so and closes; the new card follows from the reader (R8). */
export class AddModal extends Modal {
    private form: FormHandle | null = null;

    constructor(
        app: App,
        private readonly writer: WatchlistWrite,
        private readonly settings: Pick<SettingsRead<AddSettings>, "get">,
        private readonly isPhone: () => boolean,
        private readonly now: () => Date = () => new Date(),
    ) {
        super(app);
    }

    override onOpen(): void {
        this.setTitle(t("add.heading"));
        this.form = mountAddForm(this.contentEl, {
            settings: this.settings.get(),
            phone: this.isPhone(),
            nameTaken: (name) => this.writer.nameTaken(name),
            onAdd: (draft) => this.add(draft),
        });
    }

    override onClose(): void {
        this.form?.destroy();
        this.form = null;
    }

    /** Says so and closes only when the note was created; the writer reports a failure. */
    private async add(draft: EntryDraft): Promise<void> {
        const id = await this.writer.create(newEntry(draft, this.settings.get(), this.now()));
        if (id === null) return;
        new Notice(t("add.added", { name: draft.name }));
        this.close();
    }
}
