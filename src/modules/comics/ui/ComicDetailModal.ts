// The comics' detail view: the reading detail view of the design system with the chapter counter or the volume grid,
// by the comic's tracking mode, as its progress.

import { Notice } from "obsidian";
import { mountCounter } from "../../../design-system/Counter";
import { lockToggle } from "../../../design-system/lockToggle";
import { type ProgressSection, ReadingDetailModal, type ReadingDetailActions, type ReadingDetailTexts, type ReadingDetailWrite } from "../../../design-system/ReadingDetailModal";
import { toIsoDate } from "../../../shared/domain/date";
import { t } from "../../../shared/i18n";
import type { ComicEntry } from "../domain/model";
import { clearVolumes, fillVolumes, setChaptersRead, setTotalChapters, toggleVolume, trackingMode } from "../domain/progress";
import { withReleaseDate } from "../domain/release";
import { removalLocks } from "../domain/totalsLock";
import { addVolume, editVolume, removeVolume } from "../domain/volumes";
import { type ComicCardColors, comicColorsOf } from "./cardModel";
import type { ComicDetailSettings } from "./detailContext";
import { paintStats } from "./detailStats";
import { comicStatuses } from "./statuses";
import { renderVolumeGrid } from "./VolumeGrid";

export type { ComicDetailSettings };

/** What the detail view writes with. */
export type ComicDetailWrite = ReadingDetailWrite<ComicEntry>;

/** What the detail view leads to; the wiring provides it. */
export type ComicDetailActions = ReadingDetailActions<ComicEntry>;

const today = (): string => toIsoDate(new Date());

export class ComicDetailModal extends ReadingDetailModal<ComicEntry, ComicDetailSettings> {
    protected override readonly statuses = comicStatuses;

    protected override colors(settings: ComicDetailSettings): ComicCardColors {
        return comicColorsOf(settings);
    }

    protected override texts(): ReadingDetailTexts {
        return { author: (names) => t("comics.detail.author", { names }), publisher: (name) => t("comics.detail.publisher", { name }), finished: t("comics.detail.dateFinished") };
    }

    protected override withReleaseDate(e: ComicEntry, iso: string, day: string): ComicEntry {
        return withReleaseDate(e, iso, day);
    }

    protected override paintStats(host: HTMLElement, entry: ComicEntry): void {
        paintStats(host, entry, today());
    }

    /** The chapter counter or the volume grid; volumes added or all removed swap them. */
    protected override progressMode(entry: ComicEntry): string {
        return trackingMode(entry);
    }

    protected override mountProgress(host: HTMLElement, mode: string): ProgressSection {
        return mode === "volumes" ? this.mountVolumes(host) : this.mountChapters(host);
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

    private mountChapters(host: HTMLElement): ProgressSection {
        const paintLock = this.mountLock(host);
        const counter = mountCounter(host, {
            read: () => this.current().chaptersRead,
            total: () => this.current().totalChapters,
            onRead: (n) => this.queueChange((e) => setChaptersRead(e, n, this.settings(), today())),
            onTotal: (n) => this.queueChange((e) => setTotalChapters(e, n, this.settings(), today())),
            texts: { read: t("comics.detail.chapters.label"), minus: t("comics.detail.chapters.minus"), plus: t("comics.detail.chapters.plus"), total: t("comics.detail.chapters.total"), totalHint: t("comics.detail.chapters.totalHint") },
            names: { minus: "chapter-minus", plus: "chapter-plus", read: "chapters-read", total: "total-chapters" },
        });
        return { refresh: () => { counter.refresh(); paintLock(this.current()); }, destroy: () => undefined };
    }

    private mountVolumes(host: HTMLElement): ProgressSection {
        const paintLock = this.mountLock(host);
        const grid = renderVolumeGrid(host, {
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
        return { refresh: () => { grid.refresh(); paintLock(this.current()); }, destroy: () => grid.destroy() };
    }

    /**
     * Removing a volume that locks the totals shows the locked list at once, like any progress click; the notice
     * follows once the write landed with the lock.
     */
    private removeVolumeAt(index: number): void {
        const locks = removalLocks(this.current());
        this.queueChange((e) => ({ ...removeVolume(e, index), totalsLocked: e.totalsLocked || locks }));
        if (locks) this.afterWrites((stored) => { if (stored?.totalsLocked) new Notice(t("comics.form.totalsLockedNotice")); });
    }
}
