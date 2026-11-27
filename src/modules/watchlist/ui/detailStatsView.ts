// Statistics of the detail view (R9): blocks over a bar on desktop, one line, bar and percent line on the phone.

import { renderDetailBar } from "../../../design-system/DetailBar";
import { formatDuration } from "../../../shared/domain/duration";
import { t } from "../../../shared/i18n";
import type { WatchEntry } from "../domain/model";
import { detailStats } from "./detailStats";

/** Redraws the statistics of `entry` into `host`; a film has no episode figure. */
export function paintStats(host: HTMLElement, entry: WatchEntry, phone: boolean, today: string): void {
    host.empty();
    const s = detailStats(entry, today);
    const episodes = entry.type === "Movie" ? null : `${s.watched} / ${s.total}`;
    const figures: Array<[string, string]> = [
        [formatDuration(s.timeLeft), t("detail.stat.left")],
        [formatDuration(s.timeWatched), t("detail.stat.watched")],
    ];
    if (phone) {
        if (episodes !== null) figures.push([episodes.replace(/ /g, ""), t("detail.stat.episodesShort")]);
        host.createDiv({ cls: "hoard-detail__stat-line", text: figures.map(([value, label]) => `${value} ${label}`).join(" · ") });
        renderDetailBar(host, s.percent);
        host.createDiv({ cls: "hoard-detail__percent-line", text: t("detail.stat.percent", { percent: s.percent }) });
        return;
    }
    if (episodes !== null) figures.push([episodes, t("detail.stat.episodes")]);
    figures.push([`${s.percent}%`, t("detail.stat.progress")]);
    const row = host.createDiv({ cls: "hoard-detail__stat-row" });
    for (const [value, label] of figures) {
        const block = row.createDiv({ cls: "hoard-detail__stat" });
        block.createDiv({ cls: "hoard-detail__stat-value", text: value });
        block.createDiv({ cls: "hoard-detail__stat-label", text: label });
    }
    renderDetailBar(host, s.percent);
}
