// The detail view of one entry: every change is saved at once, there is no save button.

import { type App, Modal, Notice } from "obsidian";
import { type DatesField, type NotesField, paintFavorite, paintRating, renderDates, renderFooter, renderNotes, standardDates } from "../../../design-system/DetailFields";
import { type DetailGaps, mountDetailGaps } from "../../../design-system/GapIcons";
import { renderHistory } from "../../../design-system/HistoryList";
import { buildDetailHeader, confirmRemoval, markDetailRoot, openNoteOrWarn } from "../../../design-system/DetailFrame";
import { toIsoDate } from "../../../shared/domain/date";
import { t } from "../../../shared/i18n";
import { labelFor } from "../../../shared/i18n/labels";
import { detailChromeTexts } from "../../../shared/i18n/detailChrome";
import { withFavorite } from "../../../shared/domain/entry";
import { SerialQueue } from "../../../shared/util/serialQueue";
import type { WatchEntry } from "../domain/model";
import { withReleaseDate } from "../domain/release";
import { sourceKeyOf } from "../domain/sourceKey";
import type { SettingsRead } from "../../settings/exports";
import type { WatchlistRead } from "../services/WatchlistReader";
import type { WatchlistWrite } from "../services/WatchlistWriter";
import { type CollectionButton, mountCollectionButton } from "./collectionButton";
import type { DetailCollections, DetailEditor, DetailSettings, DetailSources } from "./detailContext";
import { type CreditField, type CreditKind, paintCredits, paintStudio, renderCreditsRefresh } from "./detailCredits";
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
    /** The missing data of the entry; without it the view shows no icons. */
    gaps?: DetailGaps;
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
    history: HTMLElement;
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
    private readonly queue = new SerialQueue();
    private parts: Parts | null = null;
    private notes: NotesField | null = null;
    private dates: DatesField<WatchEntry> | null = null;
    private progress: ProgressSection | null = null;
    private offChange: (() => void) | null = null;
    private offSources: (() => void) | null = null;
    private offGaps: (() => void) | null = null;
    private collection: CollectionButton | null = null;
    /** Address and name of the cover on screen (the placeholder shows the first letter); null before the first paint. */
    private shownCover: string | null = null;
    /** The entry last painted; the reader swaps the object only when the note changed. */
    private painted: WatchEntry | null = null;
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
        const phone = this.isPhone();
        markDetailRoot(this.contentEl, phone);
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
        this.offGaps?.();
        this.offGaps = null;
        this.dates?.destroy();
        this.dates = null;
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
        const { cover, heading, title, titleSlot, body } = buildDetailHeader(root, phone);
        this.offGaps = mountDetailGaps(titleSlot, this.actions.gaps, () => this.id);
        const studio = phone ? null : heading.createDiv({ cls: "hoard-detail__studio" });
        const phoneRating = phone ? this.ratingHosts(heading) : null;
        const badges = body.createDiv({ cls: "hoard-detail__badges hoard-flex-row" });
        const stats = body.createDiv({ cls: "hoard-detail__stats" });
        const credits = body.createDiv({ cls: "hoard-detail__credits" });
        const progress = root.createDiv({ cls: "hoard-detail__progress" });
        const history = root.createDiv({ cls: "hoard-detail__history" });
        const { rating, community } = phoneRating ?? this.ratingSection(root);
        this.parts = { cover, title, studio, badges, stats, rating, community, credits, progress, history };
        const chrome = detailChromeTexts();
        this.notes = renderNotes(root.createDiv({ cls: "hoard-detail__notes" }), chrome.notes, () => this.writer.readNotes(this.id), (text) => this.saveNotes(text));
        const labels = { ...chrome.dates, finished: t("detail.dateFinished") };
        const releaseChange = (e: WatchEntry, iso: string): WatchEntry => withReleaseDate(e, iso, toIsoDate(new Date()));
        this.dates = renderDates(root.createDiv({ cls: "hoard-detail__dates" }), this, this.settings().dateFormat, standardDates(labels, releaseChange));
        const footer = renderFooter(root, chrome.footer, { onRemove: () => this.remove(), onFavorite: () => void this.toggleFavorite(), onEdit: () => this.openEdit() }, "hoard-detail__collection");
        this.heart = footer.favorite;
        this.collection = mountCollectionButton(footer.slot, this.current(), () => this.entries.list(), this.collections, () => this.close());
        this.progress = this.mountProgress(progress, this.id, this.progressView());
        this.paint(this.parts);
        this.painted = this.current();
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
        section.createDiv({ cls: "hoard-detail__label", text: detailChromeTexts().ratingLabel });
        return this.ratingHosts(section.createDiv({ cls: "hoard-detail__rating-row" }));
    }

    /** The cover only when address or name changed; with `keepDraft`, the title not while its input is open. */
    private paint(parts: Parts, keepDraft = false): void {
        if (coverKey(this.current()) !== this.shownCover) this.paintCover(parts.cover);
        if (!keepDraft || !parts.title.querySelector(".hoard-detail__title-input")) paintTitle(parts.title, this);
        paintBadges(parts.badges, this, () => this.openNote());
        // phone: the credits refresh sits in the badge row
        if (this.isPhone()) renderCreditsRefresh(parts.badges, this, this.sources, () => this.paintSources());
        paintStats(parts.stats, this.current(), this.isPhone(), toIsoDate(new Date()));
        const settings = this.settings();
        paintRating(parts.rating, this, { half: settings.halfStarRatings, tiers: settings.ratingTiers });
        if (this.heart) paintFavorite(this.heart, this.current().favorite, detailChromeTexts().favorite);
        this.paintSources();
        this.paintHistory(parts.history);
    }

    private paintHistory(host: HTMLElement): void {
        renderHistory(host, this.current().history, detailChromeTexts().history, (s) => labelFor("status", s));
    }

    private paintCover(host: HTMLElement): void {
        this.shownCover = coverKey(this.current());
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
        return this.queue.run(task, "[Hoard] could not save the entry");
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
        this.repaint();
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
     * Every part from the reader's current entry: own saves and changes elsewhere take the same path. A change
     * elsewhere keeps an open title draft, which removing the input would lose or save half-typed.
     */
    private repaint(keepDraft = false): void {
        if (!this.parts) return;
        this.paint(this.parts, keepDraft);
        this.dates?.show(this.current());
        this.progress?.refresh();
        this.painted = this.current();
    }

    /**
     * Changes elsewhere (episode clicks, the note edited by hand, a fetched cover, parts added from the collection):
     * the count of missing parts follows the library; the rest repaints only when this entry changed (R9).
     */
    private onEntriesChanged(): void {
        if (!this.parts) return;
        this.collection?.recount();
        if (this.current() !== this.painted) this.repaint(true);
    }

    /** Opens the note and closes the view; a note that is gone leaves the view open with a notice (R10). */
    private openNote(): void {
        openNoteOrWarn(() => this.actions.openNote(this.id), () => this.close(), detailChromeTexts().noteMissing);
    }

    private openEdit(): void {
        const id = this.id;
        this.close();
        this.actions.openEdit(id);
    }

    /** After confirmation the note goes to the trash and the view closes; Cancel keeps both (R11). */
    private remove(): void {
        const id = this.id;
        confirmRemoval(this.actions.confirmRemove(this.current().name), {
            start: () => {
                this.removed = true;
            },
            run: () => this.enqueue(() => this.writer.remove(id)),
            done: () => {
                this.actions.removed(id);
                this.close();
            },
        });
    }
}

/** What the cover shows: the image address, or the first letter of the name without one. */
function coverKey(entry: WatchEntry): string {
    return `${entry.cover}\n${entry.name}`;
}
