// The episode grid of one season: a fill button and one cell per episode (progress R1–R3, R10).

import { setTooltip } from "obsidian";
import { t } from "../../../shared/i18n";
import type { Season } from "../domain/model";

export interface EpisodeGridOptions {
    /** The season as shown now; read on every repaint, since each click replaces it. */
    season(): Season;
    /** Episodes of the seasons before this one: the absolute number of episode n is offset + n. */
    offset: number;
    /** Cells show the number within the season instead of the absolute one. */
    perSeason: boolean;
    /** A click on the cell of episode `episode` (1-based, within the season). */
    onEpisode(episode: number): void;
    /** A click on the fill button: `fill` is true while not every episode of the season is watched. */
    onFill(fill: boolean): void;
}

export interface EpisodeGrid {
    readonly el: HTMLElement;
    /** Repaints the cells and the fill button from `season()`. */
    refresh(): void;
}

const allWatched = (s: Season): boolean => {
    const watched = new Set(s.watched);
    for (let n = 1; n <= s.episodes; n++) if (!watched.has(n)) return false;
    return s.episodes > 0;
};

function paintFill(button: HTMLElement, season: Season): void {
    const all = allWatched(season);
    button.toggleClass("hoard-episodes__fill--clear", all);
    button.textContent = all ? "✗" : "✓";
    const label = t(all ? "detail.season.clearAll" : "detail.season.markAll");
    button.setAttribute("aria-label", label);
    setTooltip(button, label);
}

function paintCell(cell: HTMLElement, season: Season, episode: number, opts: EpisodeGridOptions): void {
    const watched = season.watched.includes(episode);
    const skipped = season.skipped.includes(episode);
    const absolute = opts.offset + episode;
    cell.toggleClass("is-watched", watched);
    cell.toggleClass("is-skipped", skipped);
    cell.textContent = watched ? "✓" : skipped ? "—" : String(opts.perSeason ? episode : absolute);
    const label = t(skipped ? "detail.episodeSkipped" : "detail.episode", { num: absolute });
    cell.setAttribute("aria-label", label);
    cell.setAttribute("aria-pressed", watched ? "true" : "false");
    setTooltip(cell, label);
}

/** Renders the grid of `season()` into `parent`: watched "✓", skipped and unwatched "—", else the number. */
export function renderEpisodeGrid(parent: HTMLElement, opts: EpisodeGridOptions): EpisodeGrid {
    const grid = parent.createDiv({ cls: "hoard-episodes__grid" });
    const fill = grid.createEl("button", { cls: "hoard-episodes__fill hoard-tick-cell", attr: { type: "button" } });
    fill.addEventListener("click", () => opts.onFill(!allWatched(opts.season())));
    const cells = Array.from({ length: opts.season().episodes }, (_, i) => {
        const cell = grid.createEl("button", { cls: "hoard-episodes__cell hoard-tick-cell", attr: { type: "button" } });
        cell.addEventListener("click", () => opts.onEpisode(i + 1));
        return cell;
    });
    const refresh = (): void => {
        const season = opts.season();
        paintFill(fill, season);
        cells.forEach((cell, i) => paintCell(cell, season, i + 1, opts));
    };
    refresh();
    return { el: grid, refresh };
}
