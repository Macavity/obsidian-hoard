// Turns a comic into the type-free card model of the design system: cover or book icon, status, authors, progress.

import type { CardModel } from "../../../design-system/PosterCard";
import { t } from "../../../shared/i18n";
import { labelFor } from "../../../shared/i18n/labels";
import type { ReadonlySettings } from "../../settings/exports";
import { type ComicEntry, type ComicStatus, isComicStatus } from "../domain/model";
import { percentOf } from "../../../shared/domain/progress";
import { comicProgress, readCount, totalCount, trackingMode } from "../domain/progress";

/** The colours a card takes: per status (badge and bar), and the comics' type colour (placeholder). */
export interface ComicCardColors {
    status: Readonly<Record<string, string>>;
    type: string;
}

/** The comics' card colours from the settings; the comics share the comics' status colours (same status names). */
export function comicColorsOf(s: Pick<ReadonlySettings, "comicStatusColors" | "typeColors">): ComicCardColors {
    return { status: s.comicStatusColors, type: s.typeColors.Comics };
}

const COMPLETED: ComicStatus = "Completed";

/** `Vol. r/t` while tracked by volumes, else `Ch. r/t`, or `Ch. r` while the total is unknown. */
export function progressText(e: ComicEntry, today: string): string {
    const read = readCount(e, today);
    const total = totalCount(e, today);
    if (trackingMode(e) === "volumes") return t("comics.card.volumes", { read, total });
    return total > 0 ? t("comics.card.chapters", { read, total }) : t("comics.card.chaptersRead", { read });
}

/** No bar while the total is unknown; full once Completed. */
function progressOf(e: ComicEntry, today: string): number | undefined {
    if (totalCount(e, today) === 0) return undefined;
    return e.status === COMPLETED ? 100 : percentOf(comicProgress(e, today));
}

/** The status badge in its colour; none for a status the comics do not know. */
export function comicStatusOf(e: ComicEntry, colors: ComicCardColors["status"]): { text: string; color: string } | undefined {
    const status = e.status;
    if (!isComicStatus(status)) return undefined;
    const color = colors[status];
    return color === undefined ? undefined : { text: labelFor("comicStatus", status), color };
}

/** The card of one comic; `authorOf` gives the authors shown. */
export function toComicCard(e: ComicEntry, authorOf: (e: ComicEntry) => readonly string[], colors: ComicCardColors, today: string): CardModel {
    const status = comicStatusOf(e, colors.status);
    return {
        id: e.id,
        title: e.name,
        year: "",
        coverUrl: e.cover,
        subtitle: authorOf(e).join(", "),
        status,
        progress: progressOf(e, today),
        ...(status ? { progressColor: status.color } : {}),
        progressText: progressText(e, today),
        placeholderColor: colors.type,
        placeholderIcon: "book-open",
        ...(e.favorite ? { corner: { icon: "heart", label: t("list.card.favorite") } } : {}),
    };
}
