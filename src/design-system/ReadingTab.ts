// The list tab of an owner whose entries are read (comics, books): the authors shown come from the owner's source
// cache, cards in view without a cover ask for one, and the card menu offers Edit, the favourite and "Refresh cover".
// Knows no Type: the owner hands in its domain functions, models, statuses and texts.

import type { SearchFieldSpec } from "../shared/listing/search";
import type { BulkEntries } from "../shared/services/bulkActions";
import { changeMany, removeMany } from "../shared/services/bulkActions";
import { t } from "../shared/i18n";
import { searchHelpTexts } from "../shared/i18n/listChrome";
import type { SortChoice, Compare } from "../shared/listing/listOrder";
import { withTitleTie } from "../shared/listing/listOrder";
import type { ShelfSpec } from "../shared/listing/shelves";
import { askForMissingCover, type CardSizeSettings, cardSizeOf } from "./CardsView";
import type { FilterSectionSpec } from "./FilterPanel";
import { categorySection, platformSection, ratingSection, statusSection } from "./ListPopovers";
import type { ListBulk } from "./listBulk";
import type { ListEntry, ListTabSpec, Subscribe } from "./ListTab";
import type { ListTabTexts } from "./listTexts";
import type { RowColumn } from "./RowTable";
import type { CardMenuItem, CardModel } from "./PosterCard";
import type { NoticedRefresh } from "./refreshRun";
import type { SearchHelpField, SearchHelpTexts } from "./SearchHelpModal";
import type { ShelfCustomizeOptions } from "./ShelfCustomizeModal";
import type { SortKeySpec } from "./SortPopover";
import { type StatusLabels, type StatusVocabulary, statusPicks } from "./statusVocabulary";

/** Where a card, a row and the toolbar lead; the wiring binds the dialogs to the app. */
export interface ReadingOpeners {
    openDetail(id: string): void;
    /** Undefined: the tab has no "+". */
    openAdd?: () => void;
    /** Undefined: the card menu has no Edit. */
    openEdit?: (id: string) => void;
    /** Flips the favourite of the entry; a failed save shows a notice. */
    toggleFavorite(id: string): void;
    openSearchHelp(texts: SearchHelpTexts, fields: readonly SearchHelpField[]): void;
    openShelfCustomize(opts: ShelfCustomizeOptions): void;
}

/** What the tab takes from the sources: the authors shown, covers for cards in view, the card's cover refresh. */
export interface ReadingTabSources<E, O> {
    /** The authors shown: the note's, else the cached ones; for cards, rows, search and sorting alike. */
    authorOf(e: E): readonly string[];
    /** A card without a cover became visible. */
    queueCover(id: string): void;
    refreshCover(id: string): Promise<O>;
    /** Changes of the source data: the tab redraws. */
    onChange: Subscribe;
}

/** Without sources: the note's authors, no fetching; a cover refresh answers `noid`. */
export function noSources<E extends { author: readonly string[] }, O>(noid: O): ReadingTabSources<E, O> {
    return {
        authorOf: (e) => e.author,
        queueCover: () => undefined,
        refreshCover: () => Promise.resolve(noid),
        onChange: () => () => undefined,
    };
}

/** The owner's side of the tab; `authorOf` is the sources' authors shown. */
export interface ReadingTabParts<E extends ListEntry, R extends { id: string }, O> {
    entries: ListTabSpec<E, R>["entries"];
    state: ListTabSpec<E, R>["state"];
    settings: { get(): CardSizeSettings; onChange: Subscribe };
    openers: ReadingOpeners;
    bulk: ListBulk;
    sources: ReadingTabSources<E, O>;
    statuses: StatusLabels;
    shelves: ShelfSpec<E>;
    search(entries: readonly E[], query: string, authorOf: (e: E) => readonly string[]): ReadonlySet<string> | null;
    comparator(sort: SortChoice, today: string, authorOf: (e: E) => readonly string[]): Compare<E>;
    searchFields(authorOf: (e: E) => readonly string[]): readonly SearchFieldSpec<E>[];
    sortKeys: readonly SortKeySpec[];
    filters(entries: readonly E[]): FilterSectionSpec[];
    card(e: E, authorOf: (e: E) => readonly string[], today: string): CardModel;
    row(e: E, card: CardModel, authorOf: (e: E) => readonly string[], today: string): R;
    columns(phone: boolean): RowColumn[];
    renderCell(row: R, column: RowColumn, cell: HTMLElement): void;
    /** The placeholder icon of an empty list. */
    emptyIcon: string;
    /** "Refresh cover" in the card menu runs through it. */
    coverNotice: NoticedRefresh<O>;
    texts: { tab: ListTabTexts; refreshCover: string; searches: string };
}

/** The searched fields as the help dialog lists them. */
export function searchHelpFieldsOf<E>(fields: readonly SearchFieldSpec<E>[]): SearchHelpField[] {
    return fields.map((f) => ({ name: f.name, text: f.text !== undefined, number: f.number !== undefined }));
}

/** Edit while there is an edit form, the favourite toggle, then the cover refresh with its notice. */
function cardMenu<E extends ListEntry, R extends { id: string }, O>(model: CardModel, parts: ReadingTabParts<E, R, O>): CardMenuItem[] {
    const { openers, sources } = parts;
    const { openEdit } = openers;
    const edit: CardMenuItem[] = openEdit ? [{ label: t("list.card.edit"), run: (id) => openEdit(id) }] : [];
    return [
        ...edit,
        // the corner heart marks a favourite, so the card model says which toggle to offer
        { label: t(model.corner ? "list.card.removeFavorite" : "list.card.addFavorite"), run: (id) => openers.toggleFavorite(id) },
        { label: parts.texts.refreshCover, run: (id) => void parts.coverNotice.run(id, () => sources.refreshCover(id)) },
    ];
}

/** The filter panel sections: Status, Rating, Category, Platform; favourites are the panel's own toggle. */
export function readingFilterSections(statuses: readonly string[], statusLabel: (s: string) => string, platformLabel: (p: string) => string): (entries: readonly ListEntry[]) => FilterSectionSpec[] {
    return (entries) => [
        statusSection(statuses, { title: t("list.filter.status"), recentlyArrived: t("list.filter.recentlyArrived"), label: statusLabel }),
        ratingSection(entries, { title: t("list.filter.rating"), empty: t("list.filter.empty") }),
        categorySection(entries, { title: t("list.filter.category"), none: t("list.noCategory") }),
        platformSection(entries, { title: t("list.filter.platform"), none: t("list.noPlatform"), label: platformLabel }),
    ];
}

/**
 * The selection's delete (after `confirmDelete`, notes to the trash) and status, which goes through the same rule as
 * a single status change; a status the owner does not know fails as a whole.
 */
export function statusBulk<E>(
    statuses: StatusVocabulary<E>,
    read: BulkEntries<E>["read"],
    writer: BulkEntries<E>["writer"] & { remove(id: string): Promise<void> },
    confirmDelete: ListBulk["confirmDelete"],
    now: () => Date,
): ListBulk {
    return {
        confirmDelete,
        remove: (ids) => removeMany(ids, writer),
        setStatus: (ids, status) =>
            statuses.knows(status)
                ? changeMany(ids, (e, at) => statuses.change(e, status, at), { read, writer }, now)
                : Promise.resolve({ done: 0, failed: ids.length, failedIds: [...ids] }),
    };
}

/** The list tab's spec from the owner's parts. */
export function readingTabSpec<E extends ListEntry, R extends { id: string }, O>(parts: ReadingTabParts<E, R, O>): ListTabSpec<E, R> {
    const { sources, openers, settings } = parts;
    const authorOf = (e: E): readonly string[] => sources.authorOf(e);
    const card = (e: E, today: string): CardModel => parts.card(e, authorOf, today);
    const { openAdd } = openers;
    return {
        entries: parts.entries,
        state: parts.state,
        shelves: parts.shelves,
        search: (all, query) => parts.search(all, query, authorOf),
        comparator: (sort, today) => withTitleTie(parts.comparator(sort, today, authorOf)),
        cards: {
            model: card,
            menu: (model) => cardMenu(model, parts),
            shown: askForMissingCover((id) => sources.queueCover(id)),
            size: (phone) => cardSizeOf(settings.get(), phone),
            emptyIcon: parts.emptyIcon,
        },
        rows: {
            model: (e, today) => parts.row(e, card(e, today), authorOf, today),
            columns: (phone) => parts.columns(phone),
            renderCell: (row, column, cell) => parts.renderCell(row, column, cell),
        },
        filters: (entries) => parts.filters(entries),
        sortKeys: parts.sortKeys,
        statuses: statusPicks(parts.statuses),
        bulk: parts.bulk,
        open: {
            detail: (id) => openers.openDetail(id),
            ...(openAdd ? { add: () => openAdd() } : {}),
            searchHelp: () => openers.openSearchHelp(searchHelpTexts(parts.texts.searches), searchHelpFieldsOf(parts.searchFields(authorOf))),
            shelfCustomize: (opts) => openers.openShelfCustomize(opts),
        },
        texts: parts.texts.tab,
        redrawOn: [(cb) => settings.onChange(cb), sources.onChange],
        searchOn: [],
    };
}
