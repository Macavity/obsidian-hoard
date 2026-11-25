// The detail view of one entry: every change is saved at once, there is no save button.

import { type App, Modal, Notice } from "obsidian";
import type { DatePickerHandle } from "../../../design-system/DatePicker";
import { markDetailRoot } from "../../../design-system/detailFrame";
import { toIsoDate } from "../../../shared/domain/date";
import { t } from "../../../shared/i18n";
import type { WatchEntry } from "../domain/model";
import type { SettingsRead } from "../../settings/exports";
import type { WatchlistRead } from "../services/WatchlistReader";
import type { WatchlistWrite } from "../services/WatchlistWriter";
import type { DetailEditor, DetailSettings } from "./detailContext";
import { type NotesField, paintDates, paintRating, renderDates, renderFooter, renderNotes } from "./detailFields";
import { paintBadges, paintTitle, renderCover } from "./detailHeader";
import { paintStats } from "./detailStatsView";

/** The progress section the detail view hosts (episode grid or the film's button). */
export interface ProgressSection {
    /** Redraws from the reader's current entry. */
    refresh(): void;
    /** Removes listeners and timers; the host is emptied by the detail view. */
    destroy(): void;
}

/** What the progress section may do with the detail view around it. */
export interface ProgressView {
    /** Saves through the detail view (the film's button): pills, dates and statistics follow at once. */
    edit(change: (e: WatchEntry) => WatchEntry): Promise<void>;
    /** Repaints the statistics from `entry`, a queued state the reader does not hold yet. */
    showStats(entry: WatchEntry): void;
}

/** Builds the progress section of entry `id` into `host`. */
export type MountProgress = (host: HTMLElement, id: string, view: ProgressView) => ProgressSection;

/** What the detail view leads to; the wiring provides it. */
export interface DetailActions {
    openEdit(id: string): void;
    /** Opens the note in the editor; false when it no longer exists. */
    openNote(id: string): boolean;
    /** Asks before the entry `name` goes to the trash. */
    confirmRemove(name: string): Promise<boolean>;
    /** The entry got a new id: UI state kept under the old one follows. */
    renamed(from: string, to: string): void;
    /** The entry went to the trash: UI state kept for it is dropped. */
    removed(id: string): void;
}

/** The parts that are redrawn after a change. */
interface Parts {
    title: HTMLElement;
    badges: HTMLElement;
    stats: HTMLElement;
    rating: HTMLElement;
    progress: HTMLElement;
}

export class DetailModal extends Modal implements DetailEditor {
    private id: string;
    /** The last state this view saved or read; stands in while the reader has no entry for the id. */
    private entry: WatchEntry;
    private queue: Promise<void> = Promise.resolve();
    private parts: Parts | null = null;
    private notes: NotesField | null = null;
    private dates: DatePickerHandle[] = [];
    private progress: ProgressSection | null = null;
    private offChange: (() => void) | null = null;
    private removed = false;

    constructor(
        app: App,
        entry: WatchEntry,
        private readonly entries: WatchlistRead,
        private readonly writer: WatchlistWrite,
        private readonly settingsRead: Pick<SettingsRead<DetailSettings>, "get">,
        private readonly actions: DetailActions,
        private readonly isPhone: () => boolean,
        private readonly mountProgress: MountProgress,
    ) {
        super(app);
        this.id = entry.id;
        this.entry = entry;
    }

    current(): WatchEntry {
        return this.entries.get(this.id) ?? this.entry;
    }

    settings(): DetailSettings {
        return this.settingsRead.get();
    }

    edit(change: (e: WatchEntry) => WatchEntry): Promise<void> {
        return this.enqueue(() => this.save(change));
    }

    override onOpen(): void {
        markDetailRoot(this.contentEl);
        const phone = this.isPhone();
        this.contentEl.toggleClass("hoard-detail--phone", phone);
        this.build(phone);
        this.offChange = this.entries.onChange(() => this.onEntriesChanged());
    }

    override onClose(): void {
        // the notes field may still have the focus: closing saves it too (R6)
        if (!this.removed) this.notes?.commit();
        this.offChange?.();
        for (const d of this.dates) d.destroy();
        this.progress?.destroy();
        this.progress = null;
        this.parts = null;
        this.contentEl.empty();
    }

    private build(phone: boolean): void {
        const root = this.contentEl;
        const header = root.createDiv({ cls: "hoard-detail__header" });
        // phone: cover, title and stars in one row; badges and statistics span the width below (R13)
        const top = phone ? header.createDiv({ cls: "hoard-detail__header-top" }) : header;
        renderCover(top, this);
        const heading = top.createDiv({ cls: "hoard-detail__heading" });
        const title = heading.createDiv({ cls: "hoard-detail__title-wrap" });
        const phoneRating = phone ? heading.createDiv({ cls: "hoard-detail__rating" }) : null;
        const body = phone ? header : heading;
        const badges = body.createDiv({ cls: "hoard-detail__badges" });
        const stats = body.createDiv({ cls: "hoard-detail__stats" });
        const progress = root.createDiv({ cls: "hoard-detail__progress" });
        const rating = phoneRating ?? this.ratingSection(root);
        this.parts = { title, badges, stats, rating, progress };
        this.notes = renderNotes(root.createDiv({ cls: "hoard-detail__notes" }), () => this.writer.readNotes(this.id), (text) => this.saveNotes(text));
        this.dates = renderDates(root.createDiv({ cls: "hoard-detail__dates" }), this);
        renderFooter(root, () => this.remove(), () => this.openEdit());
        this.progress = this.mountProgress(progress, this.id, this.progressView());
        this.paint(this.parts);
    }

    private progressView(): ProgressView {
        return {
            edit: (change) => this.edit(change),
            showStats: (entry) => {
                if (this.parts) paintStats(this.parts.stats, entry, this.isPhone(), toIsoDate(new Date()));
            },
        };
    }

    private ratingSection(root: HTMLElement): HTMLElement {
        const section = root.createDiv({ cls: "hoard-detail__rating-section" });
        section.createDiv({ cls: "hoard-detail__label", text: t("detail.rating") });
        return section.createDiv({ cls: "hoard-detail__rating" });
    }

    private paint(parts: Parts): void {
        paintTitle(parts.title, this);
        paintBadges(parts.badges, this, () => this.openNote());
        paintStats(parts.stats, this.current(), this.isPhone(), toIsoDate(new Date()));
        paintRating(parts.rating, this);
    }

    /** Runs `task` after every earlier save, so each starts from the state the one before left. */
    private enqueue(task: () => Promise<void>): Promise<void> {
        const run = this.queue.then(task).catch((e: unknown) => console.error("[Hoard] could not save the entry", e));
        this.queue = run;
        return run;
    }

    /**
     * Queued episode edits go out first; the change then applies to the reader's entry, so nothing they wrote is
     * undone. A rename hands the new id to the progress section. When the reader has no entry (note gone, or its
     * properties are not valid YAML), the change applies to the last state shown and the writer reports why it
     * cannot write it; the view keeps showing what the note holds.
     */
    private async save(change: (e: WatchEntry) => WatchEntry): Promise<void> {
        await this.writer.flush();
        const before = this.current();
        const after = change(before);
        const { id, ok } = await this.writer.save(before, after);
        if (ok) {
            this.entry = { ...after, id };
            if (id !== this.id) this.moveTo(id);
        }
        if (!this.parts) return;
        this.paint(this.parts);
        paintDates(this.dates, this.current());
        this.progress?.refresh();
    }

    private moveTo(id: string): void {
        this.actions.renamed(this.id, id);
        this.id = id;
        if (!this.parts) return;
        this.progress?.destroy();
        this.parts.progress.empty();
        this.progress = this.mountProgress(this.parts.progress, id, this.progressView());
    }

    private saveNotes(text: string): void {
        void this.enqueue(() => this.writer.setNotes(this.id, text));
    }

    /** Changes elsewhere (episode clicks, the note edited by hand): statistics and progress follow (R9). */
    private onEntriesChanged(): void {
        if (!this.parts) return;
        paintStats(this.parts.stats, this.current(), this.isPhone(), toIsoDate(new Date()));
        this.progress?.refresh();
    }

    /** Opens the note and closes the view; a note that is gone leaves the view open with a notice (R10). */
    private openNote(): void {
        if (this.actions.openNote(this.id)) this.close();
        else new Notice(t("detail.noteNotFound"));
    }

    private openEdit(): void {
        const id = this.id;
        this.close();
        this.actions.openEdit(id);
    }

    /** After confirmation the note goes to the trash and the view closes; Cancel keeps both (R11). */
    private remove(): void {
        const id = this.id;
        this.actions
            .confirmRemove(this.current().name)
            .then(async (yes) => {
                if (!yes) return;
                this.removed = true;
                await this.enqueue(() => this.writer.remove(id));
                this.actions.removed(id);
                this.close();
            })
            .catch((e: unknown) => console.error("[Hoard] could not remove the entry", e));
    }
}
