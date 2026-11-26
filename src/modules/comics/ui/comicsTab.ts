// The comics tab: the list tab of the design system with the comics' cards, rows, filters, sorting, shelves and texts.
// Its own parts are the authors from the source cache, the covers fetched for cards in view and "Refresh cover".

import { askForMissingCover, cardSizeOf } from "../../../design-system/CardsView";
import type { ListBulk } from "../../../design-system/listBulk";
import type { ListTabSpec, Subscribe } from "../../../design-system/ListTab";
import type { CardMenuItem, CardModel } from "../../../design-system/PosterCard";
import type { SearchHelpField, SearchHelpTexts } from "../../../design-system/SearchHelpModal";
import type { ShelfCustomizeOptions } from "../../../design-system/ShelfCustomizeModal";
import { t, type TranslationKey } from "../../../shared/i18n";
import { labelFor } from "../../../shared/i18n/labels";
import { searchHelpTexts } from "../../../shared/i18n/listChrome";
import { withTitleTie } from "../../../shared/listing/listOrder";
import { type BulkEntries, changeMany, removeMany } from "../../../shared/services/bulkActions";
import type { ReadonlySettings, SettingsRead } from "../../settings/exports";
import { COMIC_SHELVES } from "../domain/listConfig";
import { comicSearchFields, matchedComics } from "../domain/listSearch";
import { COMIC_SORT_KEYS, comicComparator } from "../domain/listSort";
import { type ComicEntry, isComicStatus, PICKABLE_COMIC_STATUSES } from "../domain/model";
import { changeStatus } from "../domain/progress";
import { shownAuthor } from "../domain/shown";
import { type ComicCardColors, toComicCard } from "./cardModel";
import { comicFilterSections } from "./filterModel";
import { type ComicRow, comicColumns, renderComicCell, toComicRow } from "./rowModel";
import { refreshCoverWithNotice } from "./refreshAction";
import { comicsTabTexts } from "./tabTexts";
import type { ComicRefreshOutcome } from "../services/ComicRefreshService";

/** The settings the comics tab reads. */
export type ComicsTabSettings = Pick<ReadonlySettings, "comicStatusColors" | "typeColors" | "ratingTiers" | "cardSize" | "cardSizePhone" | "cardTextStyle">;

/** Where a card, a row and the toolbar lead; the wiring binds the dialogs to the app. */
export interface ComicsOpeners {
    openDetail(id: string): void;
    /** Undefined: the tab has no "+". */
    openAdd?: () => void;
    /** Undefined: the card menu has no Edit. */
    openEdit?: (id: string) => void;
    /** Flips the favourite of the comic; a failed save shows a notice. */
    toggleFavorite(id: string): void;
    openSearchHelp(texts: SearchHelpTexts, fields: readonly SearchHelpField[]): void;
    openShelfCustomize(opts: ShelfCustomizeOptions): void;
}

/** What the tab takes from the sources: the authors shown, covers for cards in view, the card's cover refresh. */
export interface ComicTabSources {
    /** The authors shown: the note's, else the cached ones; for cards, rows, search and sorting alike. */
    authorOf(e: ComicEntry): readonly string[];
    /** A card without a cover became visible. */
    queueCover(id: string): void;
    refreshCover(id: string): Promise<ComicRefreshOutcome>;
    /** Changes of the source data: the tab redraws. */
    onChange: Subscribe;
}

/** Without sources: the note's authors, no fetching. */
const NO_SOURCES: ComicTabSources = {
    authorOf: (e) => shownAuthor(e),
    queueCover: () => undefined,
    refreshCover: () => Promise.resolve("noid"),
    onChange: () => () => undefined,
};

/** The searched fields as the help dialog lists them. */
function searchHelpFields(authorOf: (e: ComicEntry) => readonly string[]): SearchHelpField[] {
    return comicSearchFields(authorOf).map((f) => ({ name: f.name, text: f.text !== undefined, number: f.number !== undefined }));
}

/** Edit while there is an edit form, the favourite toggle, then the cover refresh with its notice. */
function cardMenu(model: CardModel, openers: ComicsOpeners, sources: ComicTabSources): CardMenuItem[] {
    const { openEdit } = openers;
    const edit: CardMenuItem[] = openEdit ? [{ label: t("list.card.edit"), run: (id) => openEdit(id) }] : [];
    return [
        ...edit,
        // the corner heart marks a favourite, so the card model says which toggle to offer
        { label: t(model.corner ? "list.card.removeFavorite" : "list.card.addFavorite"), run: (id) => openers.toggleFavorite(id) },
        { label: t("comics.card.refreshCover"), run: (id) => void refreshCoverWithNotice(id, () => sources.refreshCover(id)) },
    ];
}

const colorsOf = (s: ComicsTabSettings): ComicCardColors => ({ status: s.comicStatusColors, type: s.typeColors.Comics });

/**
 * The selection's delete (after `confirmDelete`, notes to the trash) and status, which goes through the same rule as
 * a single status change; a status the comics do not know fails as a whole.
 */
export function comicsBulk(
    read: BulkEntries<ComicEntry>["read"],
    writer: BulkEntries<ComicEntry>["writer"] & { remove(id: string): Promise<void> },
    confirmDelete: ListBulk["confirmDelete"],
    now: () => Date,
): ListBulk {
    return {
        confirmDelete,
        remove: (ids) => removeMany(ids, writer),
        setStatus: (ids, status) =>
            isComicStatus(status)
                ? changeMany(ids, (e, at) => changeStatus(e, status, at), { read, writer }, now)
                : Promise.resolve({ done: 0, failed: ids.length, failedIds: [...ids] }),
    };
}

/** The comics' list tab; `sources` gives the authors shown and fetches covers. */
export function comicsTabSpec(
    entries: ListTabSpec<ComicEntry, ComicRow>["entries"],
    settings: SettingsRead<ComicsTabSettings>,
    openers: ComicsOpeners,
    store: ListTabSpec<ComicEntry, ComicRow>["state"],
    bulk: ListBulk,
    sources: ComicTabSources = NO_SOURCES,
): ListTabSpec<ComicEntry, ComicRow> {
    const authorOf = (e: ComicEntry): readonly string[] => sources.authorOf(e);
    const card = (e: ComicEntry, today: string): CardModel => toComicCard(e, authorOf, colorsOf(settings.get()), today);
    const { openAdd } = openers;
    return {
        entries,
        state: store,
        shelves: COMIC_SHELVES,
        search: (all, query) => matchedComics(all, query, authorOf),
        comparator: (sort, today) => withTitleTie(comicComparator(sort, today, authorOf)),
        cards: {
            model: card,
            menu: (model) => cardMenu(model, openers, sources),
            shown: askForMissingCover((id) => sources.queueCover(id)),
            size: (phone) => cardSizeOf(settings.get(), phone),
            emptyIcon: "book-open",
        },
        rows: {
            model: (e, today) => toComicRow(e, card(e, today), authorOf, settings.get().comicStatusColors, settings.get().ratingTiers, today),
            columns: comicColumns,
            renderCell: renderComicCell,
        },
        filters: comicFilterSections,
        sortKeys: COMIC_SORT_KEYS.map((k) => ({ id: k.id, label: t(`comics.sort.keys.${k.id}` as TranslationKey), defaultDir: k.defaultDir })),
        statuses: PICKABLE_COMIC_STATUSES.map((s) => ({ value: s, label: labelFor("comicStatus", s) })),
        bulk,
        open: {
            detail: (id) => openers.openDetail(id),
            ...(openAdd ? { add: () => openAdd() } : {}),
            searchHelp: () => openers.openSearchHelp(searchHelpTexts(t("comics.searchHelp.searches")), searchHelpFields(authorOf)),
            shelfCustomize: (opts) => openers.openShelfCustomize(opts),
        },
        texts: comicsTabTexts(),
        redrawOn: [(cb) => settings.onChange(cb), sources.onChange],
        searchOn: [],
    };
}
