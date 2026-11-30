// The comics' detail view: every change is saved at once, there is no save button.

import { type App, Modal, Notice } from "obsidian";
import { type DatesField, type NotesField, paintFavorite, paintRating, renderDates, renderFooter, renderNotes, standardDates } from "../../../design-system/DetailFields";
import { type DetailGaps, mountDetailGaps } from "../../../design-system/GapIcons";
import { lockToggle } from "../../../design-system/lockToggle";
import { renderHistory } from "../../../design-system/HistoryList";
import { buildDetailHeader, confirmRemoval, markDetailRoot, openNoteOrWarn } from "../../../design-system/DetailFrame";
import { toIsoDate } from "../../../shared/domain/date";
import { t } from "../../../shared/i18n";
import { detailChromeTexts } from "../../../shared/i18n/detailChrome";
import { labelFor } from "../../../shared/i18n/labels";
import { SerialQueue } from "../../../shared/util/serialQueue";
import type { SettingsRead } from "../../settings/exports";
import type { ComicEntry } from "../domain/model";
import { clearVolumes, fillVolumes, setChaptersRead, setTotalChapters, toggleVolume, trackingMode } from "../domain/progress";
import { withReleaseDate } from "../domain/release";
import { removalLocks } from "../domain/totalsLock";
import { addVolume, editVolume, removeVolume } from "../domain/volumes";
import type { ComicsRead } from "../services/comicsReader";
import type { ComicsWrite } from "../services/comicsWriter";
import { type ChapterCounter, renderChapterCounter } from "./chapterCounter";
import type { ComicDetailSettings, ComicEditor } from "./detailContext";
import { paintBadges, paintCover, paintTitle } from "./detailHeader";
import { paintStats } from "./detailStats";
import { type VolumeGrid, renderVolumeGrid } from "./VolumeGrid";

export type { ComicDetailSettings };

/** What the detail view writes with. */
export type ComicDetailWrite = Pick<ComicsWrite, "save" | "setNotes" | "readNotes" | "queueSave" | "flush">;

/** What the detail view leads to; the wiring provides it. */
export interface ComicDetailActions {
    /** Without it the view has no Edit button. */
    openEdit?: (id: string) => void;
    /** Opens the note in the editor; false when it no longer exists. */
    openNote(id: string): boolean;
    toggleFavorite(id: string): void;
    /** Asks before the entry `name` goes to the trash; true for yes. */
    confirmRemove(name: string): Promise<boolean>;
    /** The note of `id` goes to the trash. */
    remove(id: string): Promise<void>;
    /** The authors shown: the ones in the note, until source data adds more. */
    authorOf(e: ComicEntry): readonly string[];
    /** The publisher the sources name, from the device cache; "" for none. Without it no publisher is shown. */
    publisherOf?(e: ComicEntry): string;
    /** The sources section, drawn into the host it is given from the entry shown now, and drawn again on a repaint. */
    sources?: { render(host: HTMLElement, current: () => ComicEntry): { refresh(): void; destroy(): void } };
    /** Changes of the source data (the cached authors and publisher): the view redraws. */
    onSourcesChange?(cb: () => void): () => void;
    /** The missing data of the entry; without it the view shows no icons. */
    gaps?: DetailGaps;
}

/** The progress section of the entry's mode, redrawn from the entry shown now. */
interface Progress {
    mode: "chapters" | "volumes";
    refresh(): void;
    destroy(): void;
}

/** The parts that are redrawn after a change. */
interface Parts {
    cover: HTMLElement;
    title: HTMLElement;
    badges: HTMLElement;
    stats: HTMLElement;
    rating: HTMLElement;
    progress: HTMLElement;
    history: HTMLElement;
}

const today = (): string => toIsoDate(new Date());

export class ComicDetailModal extends Modal implements ComicEditor {
    /** The last state this view saved or read; stands in while the reader has no entry for the id. */
    private entry: ComicEntry | null = null;
    /** The state after the last progress click, shown while the reader still holds `base`. */
    private local: ComicEntry | null = null;
    private base: ComicEntry | undefined;
    private readonly queue = new SerialQueue();
    private parts: Parts | null = null;
    private notes: NotesField | null = null;
    private dates: DatesField<ComicEntry> | null = null;
    private progress: Progress | null = null;
    private sourcesView: { refresh(): void; destroy(): void } | null = null;
    private heart: HTMLElement | null = null;
    private offChange: (() => void) | null = null;
    private offSources: (() => void) | null = null;
    private offGaps: (() => void) | null = null;
    /** The cover address on screen, so a changed note repaints the cover only when it changed. */
    private shownCover = "";
    private removed = false;

    constructor(
        app: App,
        private readonly id: string,
        private readonly entries: ComicsRead,
        private readonly writer: ComicDetailWrite,
        private readonly settingsRead: Pick<SettingsRead<ComicDetailSettings>, "get">,
        private readonly actions: ComicDetailActions,
        private readonly isPhone: () => boolean,
    ) {
        super(app);
    }

    /** The queued state while the reader has not changed the entry since the click, else the reader's entry. */
    current(): ComicEntry {
        const read = this.entries.get(this.id);
        if (this.local && read === this.base) return this.local;
        this.local = null;
        const known = read ?? this.entry;
        if (!known) throw new Error("the comic detail view has no entry");
        return known;
    }

    settings(): ComicDetailSettings {
        return this.settingsRead.get();
    }

    edit(change: (e: ComicEntry) => ComicEntry): Promise<void> {
        return this.enqueue(() => this.save(change));
    }

    override onOpen(): void {
        const first = this.entries.get(this.id);
        if (!first) {
            this.close();
            return;
        }
        this.entry = first;
        this.build(this.isPhone());
        this.offChange = this.entries.onChange(() => this.onEntriesChanged());
        this.offSources = this.actions.onSourcesChange?.(() => this.repaint()) ?? null;
    }

    override onClose(): void {
        if (!this.removed) {
            // the notes field may still have the focus: closing saves it too
            this.notes?.commit();
            this.writer.flush().catch((e: unknown) => console.error("[Hoard] could not write queued edits", e));
        }
        this.offChange?.();
        this.offSources?.();
        this.offGaps?.();
        this.offGaps = null;
        this.contentEl.empty();
        this.parts = null;
        this.heart = null;
        this.dates?.destroy();
        this.dates = null;
        this.sourcesView?.destroy();
        this.sourcesView = null;
        this.progress?.destroy();
        this.progress = null;
    }

    /**
     * Desktop: cover beside title, authors, badges and progress; the stars below the progress. Phone: cover, title
     * and stars in one row; badges and progress span the width below.
     */
    private build(phone: boolean): void {
        const root = this.contentEl;
        markDetailRoot(root, phone);
        const { cover, heading, title, titleSlot, body } = buildDetailHeader(root, phone);
        this.offGaps = mountDetailGaps(titleSlot, this.actions.gaps, () => this.id);
        const phoneRating = phone ? heading.createDiv({ cls: "hoard-detail__rating" }) : null;
        const badges = body.createDiv({ cls: "hoard-detail__badges hoard-flex-row" });
        const stats = body.createDiv({ cls: "hoard-detail__stats" });
        const progress = root.createDiv({ cls: "hoard-detail__progress" });
        const history = root.createDiv({ cls: "hoard-detail__history" });
        const rating = phoneRating ?? this.ratingSection(root);
        this.parts = { cover, title, badges, stats, rating, progress, history };
        const sources = this.actions.sources;
        if (sources) this.sourcesView = sources.render(root.createDiv({ cls: "hoard-detail__sources" }), () => this.current());
        const chrome = detailChromeTexts();
        this.notes = renderNotes(root.createDiv({ cls: "hoard-detail__notes" }), chrome.notes, () => this.writer.readNotes(this.id), (text) => void this.enqueue(() => this.writer.setNotes(this.id, text)));
        const labels = { ...chrome.dates, finished: t("comics.detail.dateFinished") };
        const releaseChange = (e: ComicEntry, iso: string): ComicEntry => withReleaseDate(e, iso, today());
        this.dates = renderDates(root.createDiv({ cls: "hoard-detail__dates" }), this, this.settings().dateFormat, standardDates(labels, releaseChange));
        const { openEdit } = this.actions;
        this.heart = renderFooter(root, chrome.footer, {
            onRemove: () => this.remove(),
            onFavorite: () => this.actions.toggleFavorite(this.id),
            ...(openEdit ? { onEdit: () => this.openEdit(openEdit) } : {}),
        }).favorite;
        this.paint(this.parts);
    }

    private ratingSection(root: HTMLElement): HTMLElement {
        const section = root.createDiv({ cls: "hoard-detail__rating-section" });
        section.createDiv({ cls: "hoard-detail__label", text: detailChromeTexts().ratingLabel });
        return section.createDiv({ cls: "hoard-detail__rating" });
    }

    private paint(parts: Parts): void {
        const entry = this.current();
        this.shownCover = entry.cover;
        paintCover(parts.cover, this);
        paintTitle(parts.title, this, this.actions.authorOf(entry), this.actions.publisherOf?.(entry) ?? "");
        paintBadges(parts.badges, this, () => this.openNote());
        paintStats(parts.stats, entry, today());
        const settings = this.settings();
        paintRating(parts.rating, this, { half: settings.halfStarRatings, tiers: settings.ratingTiers });
        if (this.heart) paintFavorite(this.heart, entry.favorite, detailChromeTexts().favorite);
        this.paintProgress(parts.progress, entry);
        renderHistory(parts.history, entry.history, detailChromeTexts().history, (s) => labelFor("comicStatus", s));
    }

    /** The counter or the grid of the entry's mode; a switch of mode (volumes added or all removed) swaps them. */
    private paintProgress(host: HTMLElement, entry: ComicEntry): void {
        const mode = trackingMode(entry);
        if (this.progress?.mode !== mode) {
            this.progress?.destroy();
            host.empty();
            this.progress = mode === "volumes" ? this.mountVolumes(host) : this.mountChapters(host);
        }
        this.progress.refresh();
    }

    /** The lock of the sources' totals, at the head of the progress area; follows the entry on every repaint. */
    private mountLock(host: HTMLElement): (entry: ComicEntry) => void {
        const head = host.createDiv({ cls: "hoard-detail__lock" });
        const toggle = lockToggle(head, {
            locked: this.current().totalsLocked,
            labels: { locked: t("comics.form.totalsLock.locked"), unlocked: t("comics.form.totalsLock.unlocked") },
            onToggle: (next) => this.queueChange((e) => ({ ...e, totalsLocked: next })),
        });
        return (entry) => toggle.update(entry.totalsLocked);
    }

    private mountChapters(host: HTMLElement): Progress {
        const paintLock = this.mountLock(host);
        const counter: ChapterCounter = renderChapterCounter(host, {
            read: () => this.current().chaptersRead,
            total: () => this.current().totalChapters,
            onRead: (n) => this.queueChange((e) => setChaptersRead(e, n, this.settings(), today())),
            onTotal: (n) => this.queueChange((e) => setTotalChapters(e, n, this.settings(), today())),
        });
        return { mode: "chapters", refresh: () => { counter.refresh(); paintLock(this.current()); }, destroy: () => undefined };
    }

    private mountVolumes(host: HTMLElement): Progress {
        const paintLock = this.mountLock(host);
        const grid: VolumeGrid = renderVolumeGrid(host, {
            volumes: () => this.current().volumes,
            today,
            dateFormat: () => this.settings().dateFormat,
            onToggle: (i) => this.queueChange((e) => toggleVolume(e, i, this.settings(), today())),
            onFill: () => this.queueChange((e) => fillVolumes(e, this.settings(), today())),
            onClear: () => this.queueChange((e) => clearVolumes(e, this.settings(), today())),
            onAdd: () => this.queueChange(addVolume),
            onRemove: (i) => this.removeVolumeAt(i),
            onName: (i, name) => this.queueChange((e) => editVolume(e, i, { name })),
            onReleaseDate: (i, releaseDate) => this.queueChange((e) => editVolume(e, i, { releaseDate })),
        });
        return { mode: "volumes", refresh: () => { grid.refresh(); paintLock(this.current()); }, destroy: () => grid.destroy() };
    }

    /**
     * Removing a volume that locks the totals shows the locked list at once, like any progress click; the notice
     * follows once the write landed with the lock.
     */
    private removeVolumeAt(index: number): void {
        const locks = removalLocks(this.current());
        this.queueChange((e) => ({ ...removeVolume(e, index), totalsLocked: e.totalsLocked || locks }));
        if (!locks) return;
        void this.enqueue(async () => {
            await this.writer.flush();
            if (this.entries.get(this.id)?.totalsLocked) new Notice(t("comics.form.totalsLockedNotice"));
        });
    }

    /**
     * A progress click applies to the state shown and goes out through the writer's queue, so quick clicks end up as
     * one write; until it lands, the view shows the queued state. The reader holds no entry (note gone): nothing to do.
     */
    private queueChange(apply: (e: ComicEntry) => ComicEntry): void {
        const read = this.entries.get(this.id);
        if (!read) return;
        const after = apply(this.current());
        this.writer.queueSave(read, after);
        this.local = after;
        this.base = read;
        this.repaint();
    }

    /** Runs `task` after every earlier save, so each starts from the state the one before left. */
    private enqueue(task: () => Promise<void>): Promise<void> {
        return this.queue.run(task, "[Hoard] could not save the entry");
    }

    /** Queued progress goes out first; the change then applies to the reader's entry, so nothing it wrote is undone. */
    private async save(change: (e: ComicEntry) => ComicEntry): Promise<void> {
        await this.writer.flush();
        const before = this.current();
        const after = change(before);
        const { ok } = await this.writer.save(before, after);
        if (ok) this.entry = after;
        this.repaint();
    }

    private repaint(): void {
        if (!this.parts) return;
        this.paint(this.parts);
        this.dates?.show(this.current());
        this.sourcesView?.refresh();
    }

    /** Changes elsewhere (the note edited by hand, a fetched cover): the view follows, or closes when the entry is gone. */
    private onEntriesChanged(): void {
        if (!this.entries.get(this.id)) {
            if (!this.removed) this.close();
            return;
        }
        if (!this.parts) return;
        const cover = this.current().cover !== this.shownCover;
        this.repaint();
        if (cover) paintCover(this.parts.cover, this);
    }

    /** Opens the note and closes the view; a note that is gone leaves the view open with a notice. */
    private openNote(): void {
        openNoteOrWarn(() => this.actions.openNote(this.id), () => this.close(), detailChromeTexts().noteMissing);
    }

    private openEdit(open: (id: string) => void): void {
        this.close();
        open(this.id);
    }

    /** After confirmation the note goes to the trash and the view closes; Cancel keeps both. */
    private remove(): void {
        const id = this.id;
        confirmRemoval(this.actions.confirmRemove(this.current().name), {
            start: () => {
                this.removed = true;
            },
            run: async () => {
                await this.writer.flush();
                await this.actions.remove(id);
            },
            done: () => this.close(),
        });
    }
}
