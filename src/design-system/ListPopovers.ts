// ListPopovers: a list tab's popovers: the filter panel on the stored filters, and the view switch.

import { Menu } from "obsidian";
import { usedCategories, usedPlatforms } from "../shared/listing/category";
import { NO_CATEGORY, NO_PLATFORM } from "../shared/listing/filterCriteria";
import type { ListFilters } from "../shared/listing/listFilter";
import type { ListState } from "../shared/listing/listState";
import { ratingOptions } from "../shared/listing/ratingOptions";
import { type FilterDraft, type FilterOption, type FilterPanelTexts, type FilterSectionSpec, openFilterPanel } from "./FilterPanel";

type Exclusion = "typeExclude" | "statusExclude" | "ratingExclude" | "priorityExclude" | "categoryExclude" | "platformExclude";

/** Section id → the stored list of names it leaves out; an owner offers the sections it has. */
const EXCLUDES: Record<string, Exclusion> = {
    type: "typeExclude",
    status: "statusExclude",
    rating: "ratingExclude",
    priority: "priorityExclude",
    category: "categoryExclude",
    platform: "platformExclude",
};

/** The ids of the exclusive rows of the status and the rating section. */
const RECENTLY_ARRIVED = "recentlyArrived";
const RATING_EMPTY = "ratingEmpty";

/** One option per value, labelled by `label`. */
export const optionsOf = (values: readonly string[], label: (v: string) => string): FilterOption[] => values.map((value) => ({ value, label: label(value) }));

/** The status section in the owner's order, with "Recently arrived" as its exclusive row; labels already translated. */
export function statusSection(statuses: readonly string[], texts: { title: string; recentlyArrived: string; label(status: string): string }): FilterSectionSpec {
    return { id: "status", label: texts.title, options: optionsOf(statuses, (s) => texts.label(s)), exclusive: { id: RECENTLY_ARRIVED, label: `✦ ${texts.recentlyArrived}` } };
}

/** The ratings the entries have, with "Empty" as the exclusive row. */
export function ratingSection(entries: readonly { rating: number }[], texts: { title: string; empty: string }): FilterSectionSpec {
    return { id: "rating", label: texts.title, options: optionsOf(ratingOptions(entries), (v) => v), exclusive: { id: RATING_EMPTY, label: texts.empty } };
}

/** The categories the entries use, then "No category". */
export function categorySection(entries: readonly { category: readonly string[] }[], texts: { title: string; none: string }): FilterSectionSpec {
    return { id: "category", label: texts.title, options: [...optionsOf(usedCategories(entries), (v) => v), { value: NO_CATEGORY, label: texts.none }] };
}

/** The platforms the entries use, then "No platform". */
/** The platforms the entries use (shown through `label`), then "No platform". */
export function platformSection(entries: readonly { platform: readonly string[] }[], texts: { title: string; none: string; label: (name: string) => string }): FilterSectionSpec {
    return { id: "platform", label: texts.title, options: [...optionsOf(usedPlatforms(entries), texts.label), { value: NO_PLATFORM, label: texts.none }] };
}

export function toDraft(f: ListFilters): FilterDraft {
    const excludes: Record<string, Set<string>> = {};
    for (const [section, list] of Object.entries(EXCLUDES)) excludes[section] = new Set(f[list]);
    const exclusives = new Set<string>();
    if (f.recentlyArrivedOnly) exclusives.add(RECENTLY_ARRIVED);
    if (f.ratingEmptyOnly) exclusives.add(RATING_EMPTY);
    return { excludes, exclusives, favoritesOnly: f.favoritesOnly };
}

export function fromDraft(d: FilterDraft): ListFilters {
    const list = (section: string): string[] => [...(d.excludes[section] ?? [])];
    return {
        favoritesOnly: d.favoritesOnly,
        recentlyArrivedOnly: d.exclusives.has(RECENTLY_ARRIVED),
        ratingEmptyOnly: d.exclusives.has(RATING_EMPTY),
        typeExclude: list("type"),
        statusExclude: list("status"),
        ratingExclude: list("rating"),
        priorityExclude: list("priority"),
        categoryExclude: list("category"),
        platformExclude: list("platform"),
    };
}

export interface FilterPanelInput {
    sections: readonly FilterSectionSpec[];
    texts: FilterPanelTexts;
    filters: ListFilters;
    hasPreset: boolean;
    onApply(filters: ListFilters): void;
    onSavePreset(filters: ListFilters): void;
    onDeletePreset(): void;
}

/** The filter panel on a draft of the live filters; nothing applies before Apply. */
export function openListFilters(anchor: HTMLElement, input: FilterPanelInput): { close(): void } {
    return openFilterPanel(anchor, {
        sections: input.sections,
        draft: toDraft(input.filters),
        hasPreset: input.hasPreset,
        texts: input.texts,
        onApply: (draft) => input.onApply(fromDraft(draft)),
        onSavePreset: (draft) => input.onSavePreset(fromDraft(draft)),
        onDeletePreset: () => input.onDeletePreset(),
    });
}

/** The icon of each view, also the view button's icon while it is shown. */
export const VIEW_ICON: Record<ListState["view"], string> = { cards: "layout-grid", list: "list" };

/** Cards or list, the current one ticked. */
export function openViewMenu(anchor: HTMLElement, texts: Record<ListState["view"], string>, current: ListState["view"], onPick: (view: ListState["view"]) => void): void {
    const menu = new Menu();
    for (const view of ["cards", "list"] as const) {
        menu.addItem((item) =>
            item
                .setTitle(texts[view])
                .setIcon(VIEW_ICON[view])
                .setChecked(view === current)
                .onClick(() => onPick(view)),
        );
    }
    const rect = anchor.getBoundingClientRect();
    menu.showAtPosition({ x: rect.left, y: rect.bottom });
}
