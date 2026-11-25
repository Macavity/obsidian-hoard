// The community rating row of the detail view: a badge per source, the refresh button and the trailer button.

import { setIcon, setTooltip } from "obsidian";
import { createIconButton } from "../../../design-system/IconButton";
import { t } from "../../../shared/i18n";
import { type ShownRating, shownRatings, shownTrailer } from "../domain/shown";
import type { DetailEditor, DetailSources } from "./detailContext";
import { isRefreshing, refreshWithNotice, setBusy } from "./refreshAction";

type BadgeKind = ShownRating["label"];

// spelled out so the dead-CSS check finds each class as a literal
const BADGE_CLASS: Record<BadgeKind, string> = {
    imdb: "hoard-rating-badge--imdb",
    rt: "hoard-rating-badge--rotten-tomatoes",
    mal: "hoard-rating-badge--myanimelist",
    note: "hoard-rating-badge--note",
};

const SOURCE_NAME: Record<Exclude<BadgeKind, "note">, string> = { imdb: "IMDb", rt: "RT", mal: "MAL" };

/** One decimal below ten, none above; Rotten Tomatoes is a percentage. */
function scoreText(r: ShownRating): string {
    if (r.label === "rt") return `${Math.round(r.value)}%`;
    return r.value >= 10 ? r.value.toFixed(0) : r.value.toFixed(1);
}

/** 1234 → 1.2K, 2345678 → 2.3M. */
function votesText(votes: number): string {
    if (votes >= 1_000_000) return `${(votes / 1_000_000).toFixed(1)}M`;
    if (votes >= 1_000) return `${(votes / 1_000).toFixed(1)}K`;
    return String(votes);
}

function renderBadge(host: HTMLElement, r: ShownRating): void {
    const badge = host.createSpan({ cls: `hoard-rating-badge ${BADGE_CLASS[r.label]}` });
    badge.createSpan({ cls: "hoard-rating-badge__source", text: r.label === "note" ? t("detail.community.note") : SOURCE_NAME[r.label] });
    badge.createSpan({ cls: "hoard-rating-badge__score", text: scoreText(r) });
    if (r.votes > 0) badge.createSpan({ cls: "hoard-rating-badge__votes", text: `(${votesText(r.votes)})` });
}

/**
 * The trailer button, always there. With a link (https only) it opens the link outside Obsidian; without one it is
 * muted and fetches the trailer, with a notice on a miss. On the phone it carries the word "Trailer".
 */
function renderTrailer(host: HTMLElement, editor: DetailEditor, sources: DetailSources, phone: boolean, repaint: () => void): void {
    const entry = editor.current();
    const url = shownTrailer(entry, sources.data(entry));
    const label = url ? t("detail.trailer.watch") : t("detail.trailer.fetch");
    const button = host.createEl("button", {
        cls: url ? "hoard-trailer-btn hoard-trailer-btn--play" : "hoard-trailer-btn hoard-trailer-btn--fetch",
        attr: { type: "button", "aria-label": label },
    });
    setTooltip(button, label);
    setIcon(button.createSpan({ cls: "hoard-trailer-btn__icon" }), "play");
    if (phone) {
        button.addClass("hoard-trailer-btn--labeled");
        button.createSpan({ cls: "hoard-trailer-btn__text", text: t("detail.trailer.label") });
    }
    const id = entry.id;
    setBusy(button, isRefreshing(id, "trailer"));
    button.addEventListener("click", () => {
        if (url) {
            window.open(url, "_blank", "noopener");
            return;
        }
        setBusy(button, true);
        void refreshWithNotice(id, "trailer", () => sources.refresh(id, "trailer")).then(repaint);
    });
}

/**
 * The community rating badges of the entry (IMDb with its votes, Rotten Tomatoes, MAL), or the note's own
 * community rating as one neutral badge, or "No community rating"; then the refresh button and the trailer button.
 */
export function paintRatings(host: HTMLElement, editor: DetailEditor, sources: DetailSources, phone: boolean): void {
    host.empty();
    const repaint = (): void => paintRatings(host, editor, sources, phone);
    const entry = editor.current();
    const ratings = shownRatings(entry, sources.data(entry));
    const badges = host.createDiv({ cls: "hoard-community__badges" });
    if (ratings.length === 0) badges.createSpan({ cls: "hoard-community__empty", text: t("detail.community.empty") });
    for (const r of ratings) renderBadge(badges, r);
    const id = entry.id;
    const refresh = createIconButton(host, { icon: "refresh-cw", label: t("detail.community.refresh"), cls: "hoard-community__refresh", variant: "framed" });
    setBusy(refresh, isRefreshing(id, "rating"));
    refresh.addEventListener("click", () => {
        setBusy(refresh, true);
        void refreshWithNotice(id, "rating", () => sources.refresh(id, "rating")).then(repaint);
    });
    renderTrailer(host, editor, sources, phone, repaint);
}
