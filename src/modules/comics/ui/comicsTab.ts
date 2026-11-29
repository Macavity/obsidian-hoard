// The comics tab: the reading tab of the design system with the comics' cards, rows, filters, sorting, shelves and texts.

import type { ListBulk } from "../../../design-system/listBulk";
import type { ListTabSpec } from "../../../design-system/ListTab";
import { noSources, type ReadingOpeners, readingTabSpec, type ReadingTabSources, statusBulk } from "../../../design-system/ReadingTab";
import { type ReadingRow, renderReadingCell } from "../../../design-system/ReadingRows";
import { t, type TranslationKey } from "../../../shared/i18n";
import type { BulkEntries } from "../../../shared/services/bulkActions";
import type { ReadonlySettings, SettingsRead } from "../../settings/exports";
import { COMIC_SHELVES } from "../domain/listConfig";
import { comicSearchFields, matchedComics } from "../domain/listSearch";
import { COMIC_SORT_KEYS, comicComparator } from "../domain/listSort";
import type { ComicEntry } from "../domain/model";
import type { ComicRefreshOutcome } from "../services/ComicRefreshService";
import { comicColorsOf, toComicCard } from "./cardModel";
import { comicFilterSections } from "./filterModel";
import { coverRefresh } from "./refreshAction";
import { comicColumns, toComicRow } from "./rowModel";
import { comicStatuses } from "./statuses";
import { comicsTabTexts } from "./tabTexts";

/** The settings the comics tab reads. */
export type ComicsTabSettings = Pick<ReadonlySettings, "comicStatusColors" | "typeColors" | "ratingTiers" | "cardSize" | "cardSizePhone" | "cardTextStyle">;

/** Where a card, a row and the toolbar lead; the wiring binds the dialogs to the app. */
export type ComicsOpeners = ReadingOpeners;

/** What the tab takes from the sources: the authors shown, covers for cards in view, the card's cover refresh. */
export type ComicTabSources = ReadingTabSources<ComicEntry, ComicRefreshOutcome>;

/** The selection's delete and status; see `statusBulk`. */
export function comicsBulk(read: BulkEntries<ComicEntry>["read"], writer: BulkEntries<ComicEntry>["writer"] & { remove(id: string): Promise<void> }, confirmDelete: ListBulk["confirmDelete"], now: () => Date): ListBulk {
    return statusBulk(comicStatuses, read, writer, confirmDelete, now);
}

/** The comics' list tab; `sources` gives the authors shown and fetches covers. */
export function comicsTabSpec(
    entries: ListTabSpec<ComicEntry, ReadingRow>["entries"],
    settings: SettingsRead<ComicsTabSettings>,
    openers: ComicsOpeners,
    state: ListTabSpec<ComicEntry, ReadingRow>["state"],
    bulk: ListBulk,
    sources: ComicTabSources = noSources("noid"),
): ListTabSpec<ComicEntry, ReadingRow> {
    return readingTabSpec({
        entries, state, settings, openers, bulk, sources,
        statuses: comicStatuses,
        shelves: COMIC_SHELVES,
        search: matchedComics,
        sortKeys: COMIC_SORT_KEYS.map((k) => ({ id: k.id, label: t(`comics.sort.keys.${k.id}` as TranslationKey), defaultDir: k.defaultDir })),
        comparator: comicComparator,
        searchFields: comicSearchFields,
        filters: comicFilterSections,
        card: (e, authorOf, today) => toComicCard(e, authorOf, comicColorsOf(settings.get()), today),
        row: (e, card, authorOf, today) => toComicRow(e, card, authorOf, settings.get().comicStatusColors, settings.get().ratingTiers, today),
        columns: comicColumns,
        renderCell: renderReadingCell,
        emptyIcon: "book-open",
        coverNotice: coverRefresh,
        texts: { tab: comicsTabTexts(), refreshCover: t("comics.card.refreshCover"), searches: t("comics.searchHelp.searches") },
    });
}
