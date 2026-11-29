import type { App } from "obsidian";
import { EntryEditModal } from "../../../design-system/EntryEditModal";
import type { FormHandle } from "../../../design-system/FormShell";
import { toIsoDate } from "../../../shared/domain/date";
import { usedCategories, usedNames } from "../../../shared/listing/category";
import type { SettingsRead } from "../../settings/exports";
import { applyEdit, changedOnly, draftOf, losesVolumes } from "../domain/comicEdit";
import type { ComicEntry } from "../domain/model";
import type { ComicDraft } from "../domain/newComic";
import { editLowersTotal } from "../domain/totalsLock";
import type { ComicsRead } from "../services/comicsReader";
import type { ComicsWrite } from "../services/comicsWriter";
import { type ComicFormSettings, mountComicForm } from "./ComicForm";

export type ComicEditWrite = Pick<ComicsWrite, "save" | "flush" | "nameTaken">;

/**
 * The dialog around the comic form. Switching a comic with volumes to chapters asks first, and a no changes nothing.
 */
export class ComicEditModal extends EntryEditModal<ComicEntry, ComicDraft> {
    constructor(
        app: App,
        id: string,
        private readonly entries: Pick<ComicsRead, "get" | "list">,
        private readonly writer: ComicEditWrite,
        private readonly settings: Pick<SettingsRead<ComicFormSettings>, "get">,
        private readonly isPhone: () => boolean,
        /** Asks before volumes are taken away (the entry's name); true for yes. */
        private readonly confirmLoseVolumes: (name: string) => Promise<boolean>,
        private readonly today: () => string = () => toIsoDate(new Date()),
    ) {
        super(app, id, entries, writer);
    }

    /** The draft the form opened with; an edit applies only what differs from it. */
    private initial: ComicDraft | null = null;

    protected override mount(host: HTMLElement, entry: ComicEntry, submit: (draft: ComicDraft) => Promise<void>, cancel: () => void): FormHandle {
        const initial = draftOf(entry);
        this.initial = initial;
        return mountComicForm(host, {
            settings: this.settings.get(),
            phone: this.isPhone(),
            purpose: "edit",
            initial,
            nameTaken: (name) => this.writer.nameTaken(name, entry.id),
            categories: () => usedCategories(this.entries.list()),
            authors: () => usedNames(this.entries.list().map((e) => e.author)),
            lockRule: (draft) => editLowersTotal(entry, draft),
            onSubmit: submit,
            onCancel: cancel,
        });
    }

    protected override async apply(before: ComicEntry, submitted: ComicDraft): Promise<ComicEntry | null> {
        const draft = changedOnly(before, this.initial ?? draftOf(before), submitted);
        if (losesVolumes(before, draft) && !(await this.confirmLoseVolumes(before.name))) return null;
        return applyEdit(before, draft, this.today());
    }
}
