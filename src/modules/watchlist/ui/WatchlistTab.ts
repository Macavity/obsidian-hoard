// The watchlist tab: the list tab of the design system with the watchlist's cards, rows, filters, sorting and
// texts. Its own parts are the credits in the search, the covers fetched for cards in view and the refreshes of the card menu.

import { cardSizeToMinWidth } from "../../../design-system/CardGrid";
import type { ListTabSpec } from "../../../design-system/ListTab";
import type { CardMenuItem, CardModel } from "../../../design-system/PosterCard";
import type { RowColumn } from "../../../design-system/RowTable";
import { t, type TranslationKey } from "../../../shared/i18n";
import { labelFor } from "../../../shared/i18n/labels";
import { listChromeTexts, searchHelpTexts } from "../../../shared/i18n/listChrome";
import { withTitleTie } from "../../../shared/listing/listOrder";
import type { BulkResult } from "../../../shared/services/bulkActions";
import type { SettingsRead } from "../../settings/exports";
import type { EntryCredits } from "../domain/listSearch";
import { entryComparator, SORT_KEYS } from "../domain/listSort";
import { isWatchStatus, PICKABLE_STATUSES, type WatchEntry } from "../domain/model";
import { WATCH_SHELVES } from "../domain/shelves";
import type { WatchlistRead } from "../services/WatchlistReader";
import { toCardModel } from "./cardModel";
import { filterSections } from "./filterModel";
import { refreshWithNotice } from "./refreshAction";
import { renderRowCell } from "./rowCells";
import { type RowModel, toRowModel } from "./rowModel";
import { matchedIds, searchHelpFields } from "./tabSearch";
import type { CardSources, TabBulk, TabSettings, WatchlistOpeners } from "./tabTypes";

/** The names an entry shows, and when they change (the source cache filled in). */
export interface TabCredits {
    of(e: WatchEntry): EntryCredits;
    onChange(cb: () => void): () => void;
}


const BUCKET_LABEL: Record<string, (key: string) => string> = {
    byType: (key) => labelFor("type", key),
    byStatus: (key) => labelFor("status", key),
    byCategory: (key) => key || t("list.noCategory"),
};

/** Title and status always; the rest give way in a narrow table and on the phone. */
function columns(phone: boolean): RowColumn[] {
    const all: RowColumn[] = [
        { id: "title", label: t("list.columns.title"), width: "minmax(0, 1fr)" },
        { id: "priority", label: t("list.columns.priority"), width: "96px", hideWhenNarrow: true },
        { id: "started", label: t("list.columns.started"), width: "96px", hideWhenNarrow: true },
        { id: "rating", label: t("list.columns.rating"), width: "72px", hideWhenNarrow: true },
        { id: "status", label: t("list.columns.status"), width: "120px" },
    ];
    return phone ? all.filter((c) => !c.hideWhenNarrow) : all;
}

function texts(): ListTabSpec<WatchEntry, RowModel>["texts"] {
    return {
        ...listChromeTexts(),
        add: t("list.add"),
        empty: t("list.empty"),
        emptyList: t("list.emptyList"),
        searchPlaceholder: t("list.search.placeholder"),
        rowsHint: t("list.rows.hint"),
        shelf: (id) => t(`list.shelves.${id}` as TranslationKey),
        shelfEmpty: (id) => t(`list.shelfEmpty.${id}` as TranslationKey),
        bucket: (shelfId, key) => (BUCKET_LABEL[shelfId] ?? ((k: string) => k))(key),
    };
}

/** Edit, the favourite toggle, and the refreshes of poster and rating, each with its notice. */
function cardMenu(model: CardModel, openers: WatchlistOpeners, sources: CardSources): CardMenuItem[] {
    const refresh = (what: "poster" | "rating") => (id: string): void => {
        void refreshWithNotice(id, what, () => sources.refresh(id, what));
    };
    return [
        { label: t("list.card.edit"), run: (id) => openers.openEdit(id) },
        // the corner heart marks a favourite, so the card model says which toggle to offer
        { label: t(model.corner ? "list.card.removeFavorite" : "list.card.addFavorite"), run: (id) => openers.toggleFavorite(id) },
        { label: t("list.card.refreshPoster"), run: refresh("poster") },
        { label: t("list.card.refreshRating"), run: refresh("rating") },
    ];
}

/** Every status but To be released; the action bar offers only these, so another value fails as a whole. */
function setStatus(bulk: TabBulk, ids: readonly string[], status: string): Promise<BulkResult> {
    if (isWatchStatus(status)) return bulk.setStatus(ids, status);
    return Promise.resolve({ done: 0, failed: ids.length, failedIds: [...ids] });
}

/** The watchlist's list tab. */
export function watchlistTabSpec(
    entries: WatchlistRead,
    settings: SettingsRead<TabSettings>,
    openers: WatchlistOpeners,
    sources: CardSources,
    store: ListTabSpec<WatchEntry, RowModel>["state"],
    credits: TabCredits,
    bulk: TabBulk,
): ListTabSpec<WatchEntry, RowModel> {
    return {
        entries,
        state: store,
        shelves: WATCH_SHELVES,
        search: (all, query) => matchedIds(all, query, (e) => credits.of(e)),
        comparator: (sort, today) => withTitleTie(entryComparator(sort, { priorities: settings.get().priorities.map((p) => p.name), today })),
        cards: {
            model: (e, today) => toCardModel(e, settings.get(), today),
            menu: (model) => cardMenu(model, openers, sources),
            // only cards in view are built: one without a cover asks for it now
            shown: (model) => {
                if (!model.coverUrl) sources.queueCover(model.id);
            },
            size: (phone) => {
                const s = settings.get();
                return { minCardWidth: cardSizeToMinWidth(phone ? s.cardSizePhone : s.cardSize), textStyle: s.cardTextStyle };
            },
            emptyIcon: "film",
        },
        rows: { model: (e, today) => toRowModel(e, settings.get(), today), columns, renderCell: renderRowCell },
        filters: (all) => filterSections(all, settings.get()),
        sortKeys: SORT_KEYS.map((k) => ({ id: k.id, label: t(`list.sort.keys.${k.id}` as TranslationKey), defaultDir: k.defaultDir })),
        statuses: PICKABLE_STATUSES.map((s) => ({ value: s, label: labelFor("status", s) })),
        bulk: { confirmDelete: (count, hidden) => bulk.confirmDelete(count, hidden), remove: (ids) => bulk.remove(ids), setStatus: (ids, status) => setStatus(bulk, ids, status) },
        open: {
            detail: (id) => openers.openDetail(id),
            add: () => openers.openAdd(),
            searchHelp: () => openers.openSearchHelp(searchHelpTexts(t("list.searchHelp.searches")), searchHelpFields((e) => credits.of(e))),
            shelfCustomize: (opts) => openers.openShelfCustomize(opts),
        },
        texts: texts(),
        redrawOn: [(cb) => settings.onChange(cb)],
        searchOn: [(cb) => credits.onChange(cb)],
    };
}
