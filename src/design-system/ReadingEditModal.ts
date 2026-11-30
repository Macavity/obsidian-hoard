// The edit dialog of an owner whose entries are read (comics, books): the reading form on the entry's draft, with the
// owner's names taken, categories and authors. The owner supplies the draft, its form and the rule that applies it.

import type { App } from "obsidian";
import type { EntryBase } from "../shared/domain/entry";
import { type EditSource, type EditTarget, EntryEditModal } from "./EntryEditModal";
import type { FormHandle } from "./FormShell";
import { formBase, type ReadingDraft, type ReadingFormOptions, type ReadingFormSettings } from "./ReadingForm";

/** The owner's form: the draft of an entry, and the form mounted on it. */
export interface ReadingEditForm<E, D extends ReadingDraft> {
    draftOf(entry: E): D;
    mount(host: HTMLElement, opts: ReadingFormOptions<D>): FormHandle;
    /** True when the draft deviates from the source's totals `before` held, so the form's lock switches on. */
    lockRule?: (before: E, draft: D) => boolean;
}

export abstract class ReadingEditModal<E extends EntryBase & { author: readonly string[] }, D extends ReadingDraft> extends EntryEditModal<E, D> {
    /** The draft the form opened with; an edit applies only what differs from it. */
    private initial: D | null = null;

    constructor(
        app: App,
        id: string,
        private readonly entries: EditSource<E> & { list(): readonly E[] },
        private readonly writer: EditTarget<E> & { nameTaken(name: string, exceptId?: string): boolean },
        private readonly settings: { get(): ReadingFormSettings },
        private readonly isPhone: () => boolean,
        private readonly ownerForm: ReadingEditForm<E, D>,
    ) {
        super(app, id, entries, writer);
    }

    /** The draft the form opened with, or the one of `before` when the form never opened. */
    protected openedDraft(before: E): D {
        return this.initial ?? this.ownerForm.draftOf(before);
    }

    protected override mount(host: HTMLElement, entry: E, submit: (draft: D) => Promise<void>, cancel: () => void): FormHandle {
        const initial = this.ownerForm.draftOf(entry);
        this.initial = initial;
        const base = formBase(this.settings, this.isPhone, this.entries, (name) => this.writer.nameTaken(name, entry.id));
        const { lockRule } = this.ownerForm;
        return this.ownerForm.mount(host, {
            ...base,
            purpose: "edit",
            initial,
            ...(lockRule ? { lockRule: (draft: D) => lockRule(entry, draft) } : {}),
            onSubmit: submit,
            onCancel: cancel,
        });
    }
}
