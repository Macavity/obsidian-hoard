// The books' detail view: the reading detail view of the design system with the page counter as its progress.

import { mountCounter } from "../../../design-system/Counter";
import { type ProgressSection, ReadingDetailModal, type ReadingDetailActions, type ReadingDetailTexts, type ReadingDetailWrite } from "../../../design-system/ReadingDetailModal";
import { toIsoDate } from "../../../shared/domain/date";
import { t } from "../../../shared/i18n";
import type { BookEntry } from "../domain/model";
import { setPagesRead, setTotalPages } from "../domain/progress";
import { withReleaseDate } from "../domain/release";
import { type BookCardColors, bookColorsOf } from "./cardModel";
import type { BookDetailSettings } from "./detailContext";
import { paintStats } from "./detailStats";
import { bookStatuses } from "./statuses";

export type { BookDetailSettings };

/** What the detail view writes with. */
export type BookDetailWrite = ReadingDetailWrite<BookEntry>;

/** What the detail view leads to; the wiring provides it. */
export type BookDetailActions = ReadingDetailActions<BookEntry>;

const today = (): string => toIsoDate(new Date());

export class BookDetailModal extends ReadingDetailModal<BookEntry, BookDetailSettings> {
    protected override readonly statuses = bookStatuses;

    protected override colors(settings: BookDetailSettings): BookCardColors {
        return bookColorsOf(settings);
    }

    protected override texts(): ReadingDetailTexts {
        return { author: (names) => t("books.detail.author", { names }), publisher: (name) => t("books.detail.publisher", { name }), finished: t("books.detail.dateFinished"), lock: { locked: t("books.form.totalsLock.locked"), unlocked: t("books.form.totalsLock.unlocked") } };
    }

    protected override withReleaseDate(e: BookEntry, iso: string, day: string): BookEntry {
        return withReleaseDate(e, iso, day);
    }

    protected override paintStats(host: HTMLElement, entry: BookEntry): void {
        paintStats(host, entry);
    }

    /** One mode: the page counter. */
    protected override progressMode(): string {
        return "pages";
    }

    protected override mountProgress(host: HTMLElement): ProgressSection {
        const counter = mountCounter(host, {
            read: () => this.current().pagesRead,
            total: () => this.current().totalPages,
            onRead: (n) => this.queueChange((e) => setPagesRead(e, n, this.settings(), today())),
            onTotal: (n) => this.queueChange((e) => setTotalPages(e, n, this.settings(), today())),
            texts: { read: t("books.detail.pages.label"), minus: t("books.detail.pages.minus"), plus: t("books.detail.pages.plus"), total: t("books.detail.pages.total"), totalHint: t("books.detail.pages.totalHint") },
            names: { minus: "page-minus", plus: "page-plus", read: "pages-read", total: "total-pages" },
            bounded: true,
        });
        return { refresh: () => counter.refresh(), destroy: () => undefined };
    }
}
