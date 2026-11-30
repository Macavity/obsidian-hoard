// The detail view of an owner whose entries are read (comics, books): every change is saved at once, there is no save
// button. Progress clicks go out through the writer's queue and show at once; every other edit is one save after the
// other. The progress section is headed by the lock of the source's totals (`Totals Locked`). The owner supplies its
// statuses, colours, wording, the progress line and the progress section.

import { type App, Modal, Notice } from "obsidian";
import { type DateFormat, toIsoDate } from "../shared/domain/date";
import type { EntryBase } from "../shared/domain/entry";
import { detailChromeTexts } from "../shared/i18n/detailChrome";
import type { EntryRead } from "../shared/services/EntryReader";
import type { EntryWrite } from "../shared/storage/EntryWriter";
import { SerialQueue } from "../shared/util/serialQueue";
import { type DatesField, type FieldEditor, type NotesField, paintFavorite, paintRating, renderDates, renderFooter, renderNotes, standardDates } from "./DetailFields";
import { buildDetailHeader, confirmRemoval, markDetailRoot, openNoteOrWarn } from "./DetailFrame";
import { type DetailGaps, mountDetailGaps } from "./GapIcons";
import { paintDetailCover, renderBadgeTail } from "./DetailHeader";
import { renderHistory } from "./HistoryList";
import { type LockToggleHandle, lockToggle } from "./lockToggle";
import { type ConfiguredPlatform, platformPills } from "./PlatformField";
import { renderPillSelect } from "./PillSelect";
import type { RatingTier } from "./StarRating";
import { type StatusVocabulary, statusColor, statusPillOptions } from "./statusVocabulary";

/** The settings the view itself reads; the owner's settings extend them. */
export interface ReadingDetailSettings {
    readPlatforms: readonly ConfiguredPlatform[];
    ratingTiers: readonly RatingTier[];
    halfStarRatings: boolean;
    dateFormat: DateFormat;
}

/** What the detail view writes with. */
export type ReadingDetailWrite<E> = Pick<EntryWrite<E>, "save" | "setNotes" | "readNotes" | "queueSave" | "flush">;

/** What the detail view leads to; the wiring provides it. */
export interface ReadingDetailActions<E> {
    /** Without it the view has no Edit button. */
    openEdit?: (id: string) => void;
    /** Opens the note in the editor; false when it no longer exists. */
    openNote(id: string): boolean;
    toggleFavorite(id: string): void;
    /** Asks before the entry `name` goes to the trash; true for yes. */
    confirmRemove(name: string): Promise<boolean>;
    /** The note of `id` goes to the trash. */
    remove(id: string): Promise<void>;
    /** The authors shown: the ones in the note, else the sources' from the cache. */
    authorOf(e: E): readonly string[];
    /** The publisher the sources name, from the device cache; "" for none. Without it no publisher is shown. */
    publisherOf?(e: E): string;
    /** The sources section, drawn into the host it is given from the entry shown now, and drawn again on a repaint. */
    sources?: { render(host: HTMLElement, current: () => E): { refresh(): void; destroy(): void } };
    /** Changes of the source data (the cached authors and publisher): the view redraws. */
    onSourcesChange?(cb: () => void): () => void;
    /** The missing data of the entry; without it the view shows no icons. */
    gaps?: DetailGaps;
}

/** The owner's wording, already translated. */
export interface ReadingDetailTexts {
    author(names: string): string;
    publisher(name: string): string;
    /** The label of the finish date. */
    finished: string;
    /** The lock of the source's totals: its label while locked and while open. */
    lock: { locked: string; unlocked: string };
}

/** An entry whose totals the user may keep against the sources (`Totals Locked`). */
export interface LockableEntry extends EntryBase {
    totalsLocked: boolean;
}

/** The progress section of a mode, redrawn from the entry shown now. */
export interface ProgressSection {
    refresh(): void;
    destroy(): void;
}

const today = (): string => toIsoDate(new Date());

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

export abstract class ReadingDetailModal<E extends LockableEntry, S extends ReadingDetailSettings> extends Modal implements FieldEditor<E> {
    /** The last state this view saved or read; stands in while the reader has no entry for the id. */
    private entry: E | null = null;
    /** The state after the last progress click, shown while the reader still holds `base`. */
    private local: E | null = null;
    private base: E | undefined;
    private readonly queue = new SerialQueue();
    private parts: Parts | null = null;
    private notes: NotesField | null = null;
    private dates: DatesField<E> | null = null;
    private progress: { mode: string; section: ProgressSection; lock: LockToggleHandle } | null = null;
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
        protected readonly id: string,
        private readonly entries: Pick<EntryRead<E>, "get" | "onChange">,
        private readonly writer: ReadingDetailWrite<E>,
        private readonly settingsRead: { get(): S },
        private readonly actions: ReadingDetailActions<E>,
        private readonly isPhone: () => boolean,
    ) {
        super(app);
    }

    /** The statuses the pill offers and the rule a pick goes through. */
    protected abstract readonly statuses: StatusVocabulary<E>;
    /** The cover placeholder's and the statuses' colours. */
    protected abstract colors(settings: S): { type: string; status: Readonly<Record<string, string>> };
    protected abstract texts(): ReadingDetailTexts;
    /** The entry with the release date `iso`, judged against `today`. */
    protected abstract withReleaseDate(e: E, iso: string, today: string): E;
    /** Redraws the progress line of `entry` into `host`. */
    protected abstract paintStats(host: HTMLElement, entry: E): void;
    /** The progress section's mode for `entry`; a new mode mounts a new section. */
    protected abstract progressMode(entry: E): string;
    /** Mounts the progress section of `mode` into `host`; its changes go through `queueChange`. */
    protected abstract mountProgress(host: HTMLElement, mode: string): ProgressSection;

    /** The queued state while the reader has not changed the entry since the click, else the reader's entry. */
    current(): E {
        const read = this.entries.get(this.id);
        if (this.local && read === this.base) return this.local;
        this.local = null;
        const known = read ?? this.entry;
        if (!known) throw new Error("the detail view has no entry");
        return known;
    }

    settings(): S {
        return this.settingsRead.get();
    }

    edit(change: (e: E) => E): Promise<void> {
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
        this.progress?.section.destroy();
        this.progress = null;
    }

    /**
     * A progress click applies to the state shown and goes out through the writer's queue, so quick clicks end up as
     * one write; until it lands, the view shows the queued state. The reader holds no entry (note gone): nothing to do.
     */
    protected queueChange(apply: (e: E) => E): void {
        const read = this.entries.get(this.id);
        if (!read) return;
        const after = apply(this.current());
        this.writer.queueSave(read, after);
        this.local = after;
        this.base = read;
        this.repaint();
    }

    /**
     * `queueChange` for a change that may lock the totals by itself (`locks`): the view shows the lock at once, and
     * `notice` follows once the write landed with it.
     */
    protected queueLockingChange(apply: (e: E) => E, locks: boolean, notice: string): void {
        this.queueChange((e) => ({ ...apply(e), totalsLocked: e.totalsLocked || locks }));
        if (!locks) return;
        void this.enqueue(async () => {
            await this.writer.flush();
            if (this.entries.get(this.id)?.totalsLocked) new Notice(notice);
        });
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
        const labels = { ...chrome.dates, finished: this.texts().finished };
        const releaseChange = (e: E, iso: string): E => this.withReleaseDate(e, iso, today());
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
        const settings = this.settings();
        this.shownCover = entry.cover;
        this.paintCover(parts.cover);
        this.paintTitle(parts.title, entry);
        this.paintBadges(parts.badges, entry, settings);
        this.paintStats(parts.stats, entry);
        paintRating(parts.rating, this, { half: settings.halfStarRatings, tiers: settings.ratingTiers });
        if (this.heart) paintFavorite(this.heart, entry.favorite, detailChromeTexts().favorite);
        this.paintProgress(parts.progress, entry);
        renderHistory(parts.history, entry.history, detailChromeTexts().history, (s) => this.statuses.label(s));
    }

    /** The cover from the note's address, or the first letter in the type colour. */
    private paintCover(host: HTMLElement): void {
        const entry = this.current();
        paintDetailCover(host, { name: entry.name, cover: entry.cover, color: this.colors(this.settings()).type });
    }

    /** The title as a heading, under it the authors and the publisher when there are any. */
    private paintTitle(host: HTMLElement, entry: E): void {
        const texts = this.texts();
        const authors = this.actions.authorOf(entry);
        const publisher = this.actions.publisherOf?.(entry) ?? "";
        host.empty();
        host.createEl("h2", { cls: "hoard-detail__title", text: entry.name });
        if (authors.length > 0) host.createDiv({ cls: "hoard-detail__author", text: texts.author(authors.join(", ")) });
        if (publisher !== "") host.createDiv({ cls: "hoard-detail__author", text: texts.publisher(publisher), attr: { "data-field": "publisher" } });
    }

    /**
     * The status pill (as written and neutral for a status outside the picks), the platforms, the categories, the
     * link icon when the link is a web address, and "Open note".
     */
    private paintBadges(host: HTMLElement, entry: E, settings: S): void {
        host.empty();
        const chrome = detailChromeTexts();
        const colors = this.colors(settings).status;
        renderPillSelect(host, {
            text: this.statuses.label(entry.status),
            color: statusColor(entry.status, colors),
            label: chrome.status,
            options: statusPillOptions(this.statuses, colors),
            selected: entry.status,
            cls: "hoard-detail__status",
            onPick: (value) => {
                if (!this.statuses.knows(value)) return;
                void this.edit((e) => this.statuses.change(e, value, new Date()));
            },
        });
        renderBadgeTail(host, { platforms: platformPills(entry.platform, settings.readPlatforms), categories: entry.category, url: entry.url, linkLabel: chrome.openLink, noteLabel: chrome.openNote, onOpenNote: () => this.openNote() });
    }

    /** The lock of the totals at the head, then the section of the entry's mode; a switch of mode swaps the section. */
    private paintProgress(host: HTMLElement, entry: E): void {
        const mode = this.progressMode(entry);
        if (this.progress?.mode !== mode) {
            this.progress?.section.destroy();
            host.empty();
            const lock = this.mountLock(host, entry);
            this.progress = { mode, section: this.mountProgress(host, mode), lock };
        }
        this.progress.section.refresh();
        this.progress.lock.update(entry.totalsLocked);
    }

    /** The lock button, right-aligned: a click switches `Totals Locked` like any progress click. */
    private mountLock(host: HTMLElement, entry: E): LockToggleHandle {
        return lockToggle(host.createDiv({ cls: "hoard-detail__lock" }), {
            locked: entry.totalsLocked,
            labels: this.texts().lock,
            onToggle: (next) => this.queueChange((e) => ({ ...e, totalsLocked: next })),
        });
    }

    /** Runs `task` after every earlier save, so each starts from the state the one before left. */
    private enqueue(task: () => Promise<void>): Promise<void> {
        return this.queue.run(task, "[Hoard] could not save the entry");
    }

    /** Queued progress goes out first; the change then applies to the reader's entry, so nothing it wrote is undone. */
    private async save(change: (e: E) => E): Promise<void> {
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
        if (cover) this.paintCover(this.parts.cover);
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
