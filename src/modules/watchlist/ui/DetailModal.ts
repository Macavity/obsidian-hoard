// The detail view of one entry: every change is saved at once, there is no save button.

import { type App, Modal, Notice } from "obsidian";
import type { DatePickerHandle } from "../../../design-system/DatePicker";
import { markDetailRoot } from "../../../design-system/DetailFrame";
import { toIsoDate } from "../../../shared/domain/date";
import { t } from "../../../shared/i18n";
import { withFavorite } from "../../../shared/domain/entry";
import type { WatchEntry } from "../domain/model";
import { sourceKeyOf } from "../domain/sourceKey";
import type { SettingsRead } from "../../settings/exports";
import type { WatchlistRead } from "../services/WatchlistReader";
import type { WatchlistWrite } from "../services/WatchlistWriter";
import { type CollectionButton, mountCollectionButton } from "./collectionButton";
import type { DetailCollections, DetailEditor, DetailSettings, DetailSources } from "./detailContext";
import { type CreditField, type CreditKind, paintCredits, paintStudio, renderCreditsRefresh } from "./detailCredits";
import { type NotesField, paintDates, paintFavorite, paintRating, renderDates, renderFooter, renderNotes } from "./detailFields";
import { paintBadges, paintCover, paintTitle } from "./detailHeader";
import { paintRatings } from "./detailSources";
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
    /** Adds a director or cast name to entry `id` by hand. */
    addCredit(id: string, field: CreditField, saved: () => void): void;
    /** Sets the tab's search to the name of a director, cast member or studio; the detail view is closed by then. */
    searchCredit(kind: CreditKind, name: string): void;
}

/** The parts that are redrawn after a change. */
interface Parts {
    cover: HTMLElement;
    title: HTMLElement;
    /** Desktop only: the studios under the title; the phone shows them as a credits row. */
    studio: HTMLElement | null;
    badges: HTMLElement;
    stats: HTMLElement;
    rating: HTMLElement;
    community: HTMLElement;
    credits: HTMLElement;
    progress: HTMLElement;
}

/** The stars and, beside them, the community rating with the trailer button. */
interface RatingHosts {
    rating: HTMLElement;
    community: HTMLElement;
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
    private offSources: (() => void) | null = null;
    private collection: CollectionButton | null = null;
    /** The cover address on screen, so a changed note repaints the cover only when it changed. */
    private shownCover = "";
    private removed = false;
    private heart: HTMLElement | null = null;
    /** A favourite save is running: further clicks on the heart are ignored. */
    private savingFavorite = false;

    constructor(
        app: App,
        entry: WatchEntry,
        private readonly entries: WatchlistRead,
        private readonly writer: WatchlistWrite,
        private readonly settingsRead: Pick<SettingsRead<DetailSettings>, "get">,
        private readonly actions: DetailActions,
        private readonly isPhone: () => boolean,
        private readonly mountProgress: MountProgress,
        private readonly sources: DetailSources,
        private readonly collections: DetailCollections,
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
        return this.enqueue(async () => void (await this.save(change)));
    }

    override onOpen(): void {
        markDetailRoot(this.contentEl);
        const phone = this.isPhone();
        this.contentEl.toggleClass("hoard-detail--phone", phone);
        this.build(phone);
        this.offChange = this.entries.onChange(() => this.onEntriesChanged());
        this.offSources = this.sources.onChange((key) => {
            if (key === sourceKeyOf(this.current())) this.paintSources();
        });
        this.sources.refreshDue(this.id);
    }

    override onClose(): void {
        // the notes field may still have the focus: closing saves it too (R6)
        if (!this.removed) this.notes?.commit();
        this.offChange?.();
        this.offSources?.();
        for (const d of this.dates) d.destroy();
        this.progress?.destroy();
        this.progress = null;
        this.collection?.destroy();
        this.collection = null;
        this.heart = null;
        this.parts = null;
        this.contentEl.empty();
    }

    /**
     * Desktop: cover beside title, studios, badges, statistics and credits; the stars with the community rating
     * below the progress. Phone: cover, title, stars and community rating in one row; badges, statistics and the
     * credits (studio first) span the width below (R13).
     */
    private build(phone: boolean): void {
        const root = this.contentEl;
        const header = root.createDiv({ cls: "hoard-detail__header" });
        const top = phone ? header.createDiv({ cls: "hoard-detail__header-top" }) : header;
        const cover = top.createDiv({ cls: "hoard-detail__cover" });
        const heading = top.createDiv({ cls: "hoard-detail__heading" });
        const title = heading.createDiv({ cls: "hoard-detail__title-wrap" });
        const studio = phone ? null : heading.createDiv({ cls: "hoard-detail__studio" });
        const phoneRating = phone ? this.ratingHosts(heading) : null;
        const body = phone ? header : heading;
        const badges = body.createDiv({ cls: "hoard-detail__badges" });
        const stats = body.createDiv({ cls: "hoard-detail__stats" });
        const credits = body.createDiv({ cls: "hoard-detail__credits" });
        const progress = root.createDiv({ cls: "hoard-detail__progress" });
        const { rating, community } = phoneRating ?? this.ratingSection(root);
        this.parts = { cover, title, studio, badges, stats, rating, community, credits, progress };
        this.notes = renderNotes(root.createDiv({ cls: "hoard-detail__notes" }), () => this.writer.readNotes(this.id), (text) => this.saveNotes(text));
        this.dates = renderDates(root.createDiv({ cls: "hoard-detail__dates" }), this);
        const footer = renderFooter(root, { onRemove: () => this.remove(), onFavorite: () => void this.toggleFavorite(), onEdit: () => this.openEdit() });
        this.heart = footer.favorite;
        this.collection = mountCollectionButton(footer.collection, this.current(), () => this.entries.list(), this.collections, () => this.close());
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

    private ratingHosts(host: HTMLElement): RatingHosts {
        return { rating: host.createDiv({ cls: "hoard-detail__rating" }), community: host.createDiv({ cls: "hoard-detail__community" }) };
    }

    private ratingSection(root: HTMLElement): RatingHosts {
        const section = root.createDiv({ cls: "hoard-detail__rating-section" });
        section.createDiv({ cls: "hoard-detail__label", text: t("detail.rating") });
        return this.ratingHosts(section.createDiv({ cls: "hoard-detail__rating-row" }));
    }

    private paint(parts: Parts): void {
        this.paintCover(parts.cover);
        paintTitle(parts.title, this);
        paintBadges(parts.badges, this, () => this.openNote());
        // phone: the credits refresh sits in the badge row
        if (this.isPhone()) renderCreditsRefresh(parts.badges, this, this.sources, () => this.paintSources());
        paintStats(parts.stats, this.current(), this.isPhone(), toIsoDate(new Date()));
        paintRating(parts.rating, this);
        if (this.heart) paintFavorite(this.heart, this.current().favorite);
        this.paintSources();
    }

    private paintCover(host: HTMLElement): void {
        this.shownCover = this.current().cover;
        paintCover(host, this);
    }

    /** The sections that show source data; they follow the cache. */
    private paintSources(): void {
        const parts = this.parts;
        if (!parts) return;
        const phone = this.isPhone();
        if (parts.studio) paintStudio(parts.studio, this, this.sources, (kind, name) => this.searchCredit(kind, name));
        paintRatings(parts.community, this, this.sources, phone);
        paintCredits(parts.credits, this, this.sources, (field, saved) => this.actions.addCredit(this.id, field, saved), (kind, name) => this.searchCredit(kind, name), phone);
    }

    private searchCredit(kind: CreditKind, name: string): void {
        this.close();
        this.actions.searchCredit(kind, name);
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
    private async save(change: (e: WatchEntry) => WatchEntry, stamp = true): Promise<boolean> {
        await this.writer.flush();
        const before = this.current();
        const after = change(before);
        const { id, ok } = await (stamp ? this.writer.save(before, after) : this.writer.saveQuiet(before, after));
        if (ok) {
            this.entry = { ...after, id };
            if (id !== this.id) this.moveTo(id);
        }
        if (!this.parts) return ok;
        this.paint(this.parts);
        paintDates(this.dates, this.current());
        this.progress?.refresh();
        return ok;
    }

    /** Flips the favourite without stamping `Date Modified`; one save at a time, a failed one shows a notice. */
    private async toggleFavorite(): Promise<void> {
        if (this.savingFavorite) return;
        this.savingFavorite = true;
        let saved = false;
        await this.enqueue(async () => {
            saved = await this.save((e) => withFavorite(e, !e.favorite, new Date()), false);
        });
        this.savingFavorite = false;
        if (!saved) new Notice(t("notices.favorite.failed"));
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

    /**
     * Changes elsewhere (episode clicks, the note edited by hand, a fetched cover, parts added from the collection):
     * cover, source sections, statistics, progress and the count of missing parts follow (R9).
     */
    private onEntriesChanged(): void {
        if (!this.parts) return;
        if (this.current().cover !== this.shownCover) this.paintCover(this.parts.cover);
        this.paintSources();
        paintStats(this.parts.stats, this.current(), this.isPhone(), toIsoDate(new Date()));
        this.progress?.refresh();
        this.collection?.recount();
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
