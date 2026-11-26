import { type App, Modal, Notice } from "obsidian";
import type { EntryBase } from "../shared/domain/entry";
import { t } from "../shared/i18n";
import type { FormHandle } from "./FormShell";

/** What the edit dialog reads: the entry as the reader holds it. */
export interface EditSource<E> {
    get(id: string): E | undefined;
}

/** What the edit dialog writes through; `flush` sends queued edits first. */
export interface EditTarget<E> {
    flush(): Promise<void>;
    save(before: E, after: E): Promise<{ id: string; ok: boolean }>;
}

/**
 * The dialog around an edit form, the same for every owner: opens on the entry, saves what the form hands on, says
 * so and closes (a failed write keeps it open). The owner supplies the form and the rule that applies a draft.
 */
export abstract class EntryEditModal<E extends EntryBase, D> extends Modal {
    private form: FormHandle | null = null;
    /** The entry as the form opened with it; stands in when the reader drops it meanwhile. */
    private opened: E | null = null;

    constructor(
        app: App,
        private readonly entryId: string,
        private readonly source: EditSource<E>,
        private readonly target: EditTarget<E>,
        /** The saved note got a new id (a new name or type): what the owner keeps under the old one follows. */
        private readonly moved?: (from: string, to: string) => void,
    ) {
        super(app);
    }

    /** Mounts the form for `entry` into `host`; `submit` saves a draft, `cancel` closes the dialog. */
    protected abstract mount(host: HTMLElement, entry: E, submit: (draft: D) => Promise<void>, cancel: () => void): FormHandle;

    /** The entry after `draft`, applied to `before`; null leaves everything as it is (a question answered no). */
    protected abstract apply(before: E, draft: D): Promise<E | null>;

    override onOpen(): void {
        const entry = this.source.get(this.entryId);
        if (!entry) {
            new Notice(t("detail.noteNotFound"));
            this.close();
            return;
        }
        this.opened = entry;
        this.setTitle(t("edit.heading", { title: entry.name }));
        this.form = this.mount(this.contentEl, entry, (draft) => this.save(draft), () => this.close());
    }

    override onClose(): void {
        this.form?.destroy();
        this.form = null;
    }

    /**
     * Queued edits go out first; the draft then applies to the entry as the reader holds it now, or as the form opened
     * with it when the reader dropped it (the writer then reports why it cannot write). Says so and closes only when
     * the note was written.
     */
    private async save(draft: D): Promise<void> {
        await this.target.flush();
        const before = this.source.get(this.entryId) ?? this.opened;
        if (!before) return;
        const after = await this.apply(before, draft);
        if (!after) return;
        const { id, ok } = await this.target.save(before, after);
        if (!ok) return;
        if (id !== this.entryId) this.moved?.(this.entryId, id);
        new Notice(t("edit.updated", { name: after.name }));
        this.close();
    }
}
