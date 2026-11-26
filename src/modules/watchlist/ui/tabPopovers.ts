// The toolbar's popovers with the watchlist's texts: filters, sorting and the view switch.

import { Menu } from "obsidian";
import { openFilterPanel } from "../../../design-system/FilterPanel";
import { openSortPopover } from "../../../design-system/SortPopover";
import { t, type TranslationKey } from "../../../shared/i18n";
import type { SortChoice } from "../../../shared/listing/listOrder";
import type { ReadonlySettings } from "../../settings/exports";
import type { ListFilters } from "../../../shared/listing/listFilter";
import type { ListState } from "../../../shared/listing/listState";
import { SORT_KEYS } from "../domain/listSort";
import type { WatchEntry } from "../domain/model";
import { filterPanelTexts, filterSections, fromDraft, toDraft } from "./filterModel";

export type ListView = ListState["view"];

export interface FilterPanelInput {
    entries: readonly WatchEntry[];
    settings: Pick<ReadonlySettings, "priorities">;
    filters: ListFilters;
    hasPreset: boolean;
    onApply(filters: ListFilters): void;
    onSavePreset(filters: ListFilters): void;
    onDeletePreset(): void;
}

/** The filter panel on a draft of the live filters; nothing applies before Apply. */
export function openWatchlistFilters(anchor: HTMLElement, input: FilterPanelInput): { close(): void } {
    return openFilterPanel(anchor, {
        sections: filterSections(input.entries, input.settings),
        draft: toDraft(input.filters),
        hasPreset: input.hasPreset,
        texts: filterPanelTexts(),
        onApply: (draft) => input.onApply(fromDraft(draft)),
        onSavePreset: (draft) => input.onSavePreset(fromDraft(draft)),
        onDeletePreset: () => input.onDeletePreset(),
    });
}

export function openWatchlistSort(anchor: HTMLElement, choice: SortChoice, onChange: (choice: SortChoice) => void): { close(): void } {
    return openSortPopover(anchor, {
        keys: SORT_KEYS.map((k) => ({ id: k.id, label: t(`list.sort.keys.${k.id}` as TranslationKey), defaultDir: k.defaultDir })),
        choice,
        texts: {
            sortBy: t("list.sort.sortBy"),
            thenBy: t("list.sort.thenBy"),
            none: t("list.sort.none"),
            ascending: t("list.sort.ascending"),
            descending: t("list.sort.descending"),
        },
        onChange,
    });
}

/** The icon of each view, also the view button's icon while it is shown. */
export const VIEW_ICON: Record<ListView, string> = { cards: "layout-grid", list: "list" };

/** Cards or list, the current one ticked. */
export function openViewMenu(anchor: HTMLElement, current: ListView, onPick: (view: ListView) => void): void {
    const menu = new Menu();
    for (const view of ["cards", "list"] as const) {
        menu.addItem((item) =>
            item
                .setTitle(t(`list.view.${view}`))
                .setIcon(VIEW_ICON[view])
                .setChecked(view === current)
                .onClick(() => onPick(view)),
        );
    }
    const rect = anchor.getBoundingClientRect();
    menu.showAtPosition({ x: rect.left, y: rect.bottom });
}
