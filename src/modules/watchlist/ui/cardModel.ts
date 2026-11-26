// Turns watch entries into the type-free card models of the design system, in grid order.

import { NEUTRAL_COLOR } from "../../../shared/domain/color";
import type { CardModel } from "../../../design-system/PosterCard";
import { t } from "../../../shared/i18n";
import { labelFor } from "../../../shared/i18n/labels";
import type { CollectionPart } from "../domain/collectionMatch";
import { type WatchEntry, type WatchStatus, isWatchStatus } from "../domain/model";
import { countingEpisodes, progressPercent } from "../domain/progress";
import type { ReadonlySettings } from "../../settings/exports";

/** The settings a card reads. */
export type CardSettings = Pick<ReadonlySettings, "typeColors" | "statusColors" | "coloredTypeBadges">;

const YEAR = /^(\d{4})/;

const COMPLETED: WatchStatus = "Completed";

/** No bar without counting episodes (a film never has any); full once Completed. */
function progressOf(entry: WatchEntry, today: string): number | undefined {
    if (countingEpisodes(entry, today) === 0) return undefined;
    return entry.status === COMPLETED ? 100 : progressPercent(entry, today);
}

function statusOf(entry: WatchEntry, settings: CardSettings): CardModel["status"] {
    const status = entry.status;
    if (!isWatchStatus(status)) return undefined;
    return { text: labelFor("status", status), color: settings.statusColors[status] ?? NEUTRAL_COLOR };
}

/** The card of one entry: type badge and placeholder in the type colour, the badge plain text unless coloured badges are on. */
export function toCardModel(entry: WatchEntry, settings: CardSettings, today: string): CardModel {
    const typeColor = settings.typeColors[entry.type] ?? NEUTRAL_COLOR;
    return {
        id: entry.id,
        title: entry.name,
        year: YEAR.exec(entry.releaseDate)?.[1] ?? "",
        coverUrl: entry.cover,
        badge: { text: labelFor("type", entry.type), color: typeColor, colored: settings.coloredTypeBadges },
        status: statusOf(entry, settings),
        progress: progressOf(entry, today),
        placeholderColor: typeColor,
    };
}

/** The card of a collection part the library lacks: a film with the badge "Not added". */
export function missingPartCard(part: CollectionPart, settings: CardSettings): CardModel {
    const typeColor = settings.typeColors.Movie ?? NEUTRAL_COLOR;
    return {
        id: `tmdb:${part.tmdbId}`,
        title: part.title,
        year: YEAR.exec(part.releaseDate)?.[1] ?? "",
        coverUrl: part.posterUrl,
        badge: { text: labelFor("type", "Movie"), color: typeColor, colored: settings.coloredTypeBadges },
        status: { text: t("detail.collection.notAdded"), color: NEUTRAL_COLOR },
        placeholderColor: typeColor,
    };
}

/** Milliseconds of `Date Added`, or null when it is missing or unreadable. */
function addedAt(entry: WatchEntry): number | null {
    const ms = Date.parse(entry.dateAdded);
    return Number.isNaN(ms) ? null : ms;
}

function byTitleThenId(a: WatchEntry, b: WatchEntry): number {
    const byTitle = a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
    if (byTitle !== 0) return byTitle;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Newest `Date Added` first, entries without a readable one last; ties by title (ignoring case), then id. */
export function orderNewestFirst(entries: readonly WatchEntry[]): WatchEntry[] {
    const keyed = entries.map((entry) => ({ entry, at: addedAt(entry) }));
    keyed.sort((a, b) => {
        if (a.at !== b.at) {
            if (a.at === null) return 1;
            if (b.at === null) return -1;
            return b.at - a.at;
        }
        return byTitleThenId(a.entry, b.entry);
    });
    return keyed.map((k) => k.entry);
}
