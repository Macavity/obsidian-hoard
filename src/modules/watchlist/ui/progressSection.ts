// The progress section of the detail view: episode grids per season, or the film's button (progress R1–R4, R9–R11).

import { setIcon } from "obsidian";
import { NEUTRAL_COLOR } from "../../../shared/domain/color";
import { formatDate } from "../../../shared/domain/date";
import { t } from "../../../shared/i18n";
import type { Season, WatchEntry } from "../domain/model";
import { clearSeason, fillSeason, isReleased, stampWatched, toggleEpisode, toggleMovieWatched } from "../domain/progress";
import type { ReadonlySettings, SettingsRead } from "../../settings/exports";
import type { WatchlistRead } from "../services/WatchlistReader";
import type { WatchlistWrite } from "../services/WatchlistWriter";
import type { MountProgress, ProgressSection, ProgressView } from "./DetailModal";
import { type EpisodeGrid, renderEpisodeGrid } from "./EpisodeGrid";
import { lockToggle } from "../../../design-system/lockToggle";
import { renderMarkWatchedButton } from "./MarkWatchedButton";

/** The settings the progress section reads; they include the rules of `domain/progress`. */
export type ProgressSettings = Pick<ReadonlySettings, "seasonPalette" | "episodeNumbering" | "dateFormat" | "autoCompleteOnLastEpisode" | "setFinishDateAutomatically">;

/** Which seasons are collapsed, per entry: UI state on the device, never in the note. */
export interface SeasonFolds {
    /** 0-based indices of the collapsed seasons of entry `id`. */
    get(id: string): readonly number[];
    set(id: string, collapsed: readonly number[]): void;
}

const COMPLETED = "Completed";

/** A progress change that stamps `Last Watched` when it adds an episode or completes the entry. */
const watching = (change: (e: WatchEntry) => WatchEntry) => (e: WatchEntry): WatchEntry => stampWatched(e, change(e), new Date());

/** "10 eps", or "10 eps (2 to skip)" with skipped episodes. */
const countText = (s: Season): string =>
    s.skipped.length > 0 ? t("detail.season.episodesSkipped", { count: s.episodes, skip: s.skipped.length }) : t("detail.season.episodes", { count: s.episodes });

/**
 * The progress section of one entry. Episode and season clicks go out through the writer's queue, so quick clicks
 * end up as one write; until it lands, the section shows the queued state and hands it to the view's statistics.
 * Status pill, priority pill and watched date are not redrawn after such a click (progress R6). The film's button
 * saves through the detail view, which redraws all of them.
 */
class EpisodeProgress implements ProgressSection {
    /** The state after the last click, shown while the reader still holds `base`. */
    private local: WatchEntry | null = null;
    private base: WatchEntry | undefined;
    /** The entry the grids were last drawn from. */
    private drawn: WatchEntry | undefined;
    private readonly grids = new Map<number, EpisodeGrid>();
    private readonly collapsed: Set<number>;

    constructor(
        private readonly host: HTMLElement,
        private readonly id: string,
        private readonly view: ProgressView,
        private readonly entries: WatchlistRead,
        private readonly writer: WatchlistWrite,
        private readonly settings: Pick<SettingsRead<ProgressSettings>, "get">,
        private readonly folds: SeasonFolds,
        private readonly today: () => string,
    ) {
        this.collapsed = new Set(folds.get(id));
        this.render();
    }

    refresh(): void {
        this.render();
        if (this.local) this.view.showStats(this.local);
    }

    destroy(): void {
        this.writer.flush().catch((e: unknown) => console.error("[Hoard] could not write queued edits", e));
    }

    /** The queued state while the reader has not changed the entry since the click, else the reader's entry. */
    private shown(): WatchEntry | undefined {
        const current = this.entries.get(this.id);
        if (this.local && current === this.base) return this.local;
        this.local = null;
        return current;
    }

    /**
     * Applies a click to the shown state and queues it. When the reader dropped the entry meanwhile (note gone, or
     * its properties are not valid YAML), the click still goes to the writer, which reports why it cannot write it;
     * the grids stay as drawn.
     */
    private change(apply: (e: WatchEntry) => WatchEntry): void {
        const current = this.entries.get(this.id);
        const shown = this.shown();
        if (!current || !shown) {
            if (this.drawn) this.writer.queueSave(this.drawn, apply(this.drawn));
            return;
        }
        const after = apply(shown);
        this.writer.queueSave(current, after);
        this.local = after;
        this.base = current;
        for (const grid of this.grids.values()) grid.refresh();
        this.view.showStats(after);
    }

    private render(): void {
        this.host.empty();
        this.grids.clear();
        const entry = this.shown();
        if (!entry) return;
        this.drawn = entry;
        if (entry.type === "Movie") {
            this.renderMovie();
            return;
        }
        // a series without episodes has no progress section
        if (!entry.seasons.some((s) => s.episodes > 0)) return;
        const list = this.host.createDiv({ cls: "hoard-episodes" });
        this.renderLock(list, entry);
        let offset = 0;
        entry.seasons.forEach((season, index) => {
            this.renderSeason(list, season, index, offset);
            offset += season.episodes;
        });
    }

    /** The lock on the source's seasons, above the list; a click saves the flipped flag like any user change. */
    private renderLock(list: HTMLElement, entry: WatchEntry): void {
        const row = list.createDiv({ cls: "hoard-episodes__lock" });
        lockToggle(row, {
            locked: entry.seasonsLocked,
            labels: { locked: t("edit.seasonsLock.locked"), unlocked: t("edit.seasonsLock.unlocked") },
            onToggle: (locked) => {
                void this.view.edit((e) => ({ ...e, seasonsLocked: locked }));
            },
        });
    }

    private renderMovie(): void {
        const row = this.host.createDiv({ cls: "hoard-episodes__movie" });
        renderMarkWatchedButton(row, () => this.shown()?.status === COMPLETED, () => {
            void this.view.edit(watching((e) => toggleMovieWatched(e, this.today())));
        });
    }

    /** Head with the coloured name and the episode count; an unreleased season shows its date and no grid (R11). */
    private renderSeason(list: HTMLElement, season: Season, index: number, offset: number): void {
        const settings = this.settings.get();
        const wrap = list.createDiv({ cls: "hoard-episodes__season" });
        const released = isReleased(season, this.today());
        const header = wrap.createEl(released ? "button" : "div", { cls: "hoard-episodes__header" });
        const palette = settings.seasonPalette;
        header.createSpan({ cls: "hoard-episodes__badge", text: season.name }).setCssProps({
            "--hoard-episodes-season-color": palette[index % palette.length] ?? NEUTRAL_COLOR,
        });
        if (!released) {
            header.createSpan({ cls: "hoard-episodes__count", text: t("detail.season.releases", { date: formatDate(season.releaseDate, settings.dateFormat) }) });
            return;
        }
        header.setAttribute("type", "button");
        header.createSpan({ cls: "hoard-episodes__count", text: countText(season) });
        setIcon(header.createSpan({ cls: "hoard-episodes__chevron" }), "chevron-right");
        const paint = (): void => {
            const open = !this.collapsed.has(index);
            header.setAttribute("aria-expanded", open ? "true" : "false");
            this.grids.get(index)?.el.remove();
            this.grids.delete(index);
            if (open) this.grids.set(index, this.renderGrid(wrap, season, index, offset));
        };
        header.addEventListener("click", () => {
            this.toggleFold(index);
            paint();
        });
        paint();
    }

    private renderGrid(wrap: HTMLElement, season: Season, index: number, offset: number): EpisodeGrid {
        const settings = this.settings.get();
        return renderEpisodeGrid(wrap, {
            season: () => this.shown()?.seasons[index] ?? season,
            offset,
            perSeason: settings.episodeNumbering === "per-season",
            onEpisode: (episode) => this.change(watching((e) => toggleEpisode(e, index, episode, this.settings.get(), this.today()))),
            onFill: (fill) => this.change(watching((e) => (fill ? fillSeason : clearSeason)(e, index, this.settings.get(), this.today()))),
        });
    }

    /** Remembers the collapsed seasons on the device (R4). */
    private toggleFold(index: number): void {
        if (!this.collapsed.delete(index)) this.collapsed.add(index);
        this.folds.set(this.id, [...this.collapsed].sort((a, b) => a - b));
    }
}

/** The progress section for the detail view; instances come from the wiring. */
export function progressMount(
    entries: WatchlistRead,
    writer: WatchlistWrite,
    settings: Pick<SettingsRead<ProgressSettings>, "get">,
    folds: SeasonFolds,
    today: () => string,
): MountProgress {
    return (host, id, view) => new EpisodeProgress(host, id, view, entries, writer, settings, folds, today);
}
