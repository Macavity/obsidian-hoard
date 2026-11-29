// The translated texts every list tab shares, and the search help of any list; owners add their own wording.

import { failedNotes } from "./failedNotes";
import { t, type TranslationKey } from "./index";

/** Toolbar, selection, popovers, counts and the results of a bulk run, in the current language. */
export function listChromeTexts() {
    return {
        searchClear: t("list.search.clear"),
        searchHelp: t("list.search.help"),
        showActions: t("list.toolbar.showActions"),
        showSearch: t("list.toolbar.showSearch"),
        savedFilter: t("list.filter.savedFilter"),
        filters: t("list.filter.button"),
        filtersActive: t("list.filter.active"),
        clearFilters: t("list.filter.clear"),
        clearFiltersTip: t("list.filter.clearTip"),
        sort: t("list.sort.button"),
        sortPopover: {
            sortBy: t("list.sort.sortBy"),
            thenBy: t("list.sort.thenBy"),
            none: t("list.sort.none"),
            ascending: t("list.sort.ascending"),
            descending: t("list.sort.descending"),
        },
        filterPanel: {
            selectAll: t("list.filter.selectAll"),
            deselectAll: t("list.filter.deselectAll"),
            save: t("list.filter.save"),
            delete: t("list.filter.delete"),
            favorites: t("list.filter.favorites"),
            all: t("list.filter.all"),
            apply: t("list.filter.apply"),
        },
        view: t("list.view.button"),
        viewCards: t("list.view.cards"),
        viewList: t("list.view.list"),
        select: t("list.select.button"),
        cancel: t("list.select.cancel"),
        selectAll: t("list.select.all"),
        selectNone: t("list.select.none"),
        selectAllIn: (label: string) => t("list.select.allIn", { label }),
        deleteSelected: t("list.select.delete"),
        statusPlaceholder: t("list.select.status"),
        moreActions: t("list.card.moreActions"),
        rowsCustomize: t("list.rows.customize"),
        moveUp: t("list.rows.moveUp"),
        moveDown: t("list.rows.moveDown"),
        count: (count: number) => t("list.count", { count }),
        hiddenSelected: (count: number) => t("list.select.hidden", { count }),
        removed: ({ done, failed, failedIds }: { done: number; failed: number; failedIds: readonly string[] }) =>
            failed > 0 ? t("notices.bulk.removeFailed", { done, failed, names: failedNotes(failedIds) }) : t("notices.bulk.removed", { count: done }),
        statusSet: (status: string, { done, failed, failedIds }: { done: number; failed: number; failedIds: readonly string[] }) =>
            failed > 0
                ? t("notices.bulk.statusFailed", { status, done, failed, names: failedNotes(failedIds) })
                : t("notices.bulk.statusSet", { status, count: done }),
    };
}

/**
 * The chrome plus the owner's own wording, from its text group `group` (`list` for the watchlist, `comics`, `books`): "+",
 * the empty hints, the search placeholder, the rows hint and the shelves. `buckets` labels the buckets of each grouping.
 */
export function listTabTexts(group: "list" | "comics" | "books", buckets: Readonly<Record<string, (key: string) => string>>) {
    const text = (key: string): string => t(`${group}.${key}` as TranslationKey);
    return {
        ...listChromeTexts(),
        // The books group keeps its add texts together (`add.label`, `add.editionLink`); the others have one string.
        add: group === "books" ? text("add.label") : text("add"),
        empty: text("empty"),
        emptyList: text("emptyList"),
        searchPlaceholder: text("search.placeholder"),
        rowsHint: text("rows.hint"),
        shelf: (id: string) => text(`shelves.${id}`),
        shelfEmpty: (id: string) => text(`shelfEmpty.${id}`),
        bucket: (shelfId: string, key: string) => (buckets[shelfId] ?? ((k: string) => k))(key),
    };
}

const EXAMPLES = ["exampleBoth", "examplePhrase", "exampleOneField", "exampleEither", "exampleMinus", "exampleRange", "exampleMix"] as const;

/** The texts of the search help dialog; `searches` heads the fields the list searches. */
export function searchHelpTexts(searches: string) {
    return {
        title: t("list.searchHelp.title"),
        intro: t("list.searchHelp.intro"),
        examples: EXAMPLES.map((key) => t(`list.searchHelp.${key}`)),
        searches,
        numberRanges: t("list.searchHelp.numberRanges"),
        note: t("list.searchHelp.note"),
    };
}
