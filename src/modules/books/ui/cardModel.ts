// Turns a book into the type-free card model of the design system: cover or book icon, status, authors, pages.

import type { CardModel } from "../../../design-system/PosterCard";
import { t } from "../../../shared/i18n";
import { labelFor } from "../../../shared/i18n/labels";
import type { ReadonlySettings } from "../../settings/exports";
import { type BookEntry, type BookStatus, isBookStatus } from "../domain/model";
import { percentOf } from "../../../shared/domain/progress";
import { bookProgress } from "../domain/progress";

/** The colours a card takes: per status (badge and bar), and the books' type colour (placeholder). */
export interface BookCardColors {
    status: Readonly<Record<string, string>>;
    type: string;
}

/** The books' card colours from the settings; the books share the comics' status colours (same status names). */
export function bookColorsOf(s: Pick<ReadonlySettings, "comicStatusColors" | "typeColors">): BookCardColors {
    return { status: s.comicStatusColors, type: s.typeColors.Books };
}

const COMPLETED: BookStatus = "Completed";

/** `p. r/t`, or `p. r` while the total is unknown. */
export function progressText(e: BookEntry): string {
    const read = e.pagesRead;
    return e.totalPages > 0 ? t("books.card.pages", { read, total: e.totalPages }) : t("books.card.pagesRead", { read });
}

/** No bar while the total is unknown; full once Completed. */
function progressOf(e: BookEntry): number | undefined {
    if (e.totalPages <= 0) return undefined;
    return e.status === COMPLETED ? 100 : percentOf(bookProgress(e));
}

/** The status badge in its colour; none for a status the books do not know. */
export function bookStatusOf(e: BookEntry, colors: BookCardColors["status"]): { text: string; color: string } | undefined {
    const status = e.status;
    if (!isBookStatus(status)) return undefined;
    const color = colors[status];
    return color === undefined ? undefined : { text: labelFor("comicStatus", status), color };
}

/** The card of one book; `authorOf` gives the authors shown. */
export function toBookCard(e: BookEntry, authorOf: (e: BookEntry) => readonly string[], colors: BookCardColors): CardModel {
    const status = bookStatusOf(e, colors.status);
    return {
        id: e.id,
        title: e.name,
        year: "",
        coverUrl: e.cover,
        subtitle: authorOf(e).join(", "),
        status,
        progress: progressOf(e),
        ...(status ? { progressColor: status.color } : {}),
        progressText: progressText(e),
        placeholderColor: colors.type,
        placeholderIcon: "book",
        ...(e.favorite ? { corner: { icon: "heart", label: t("list.card.favorite") } } : {}),
    };
}
