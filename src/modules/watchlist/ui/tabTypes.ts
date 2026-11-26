// What the watchlist tab and its views are given from outside, and the hooks they share.

import type { SearchHelpField, SearchHelpTexts } from "../../../design-system/SearchHelpModal";
import type { ShelfCustomizeOptions } from "../../../design-system/ShelfCustomizeModal";
import type { ReadonlySettings } from "../../settings/exports";
import type { RefreshOutcome } from "../services/SourceRefreshService";
import type { RowSettings } from "./rowModel";

/** The settings the tab reads. */
export type TabSettings = RowSettings & Pick<ReadonlySettings, "cardSize" | "cardSizePhone" | "cardTextStyle">;

/** Where a card, a row and the toolbar lead; the wiring binds the dialogs to the app. */
export interface WatchlistOpeners {
    openDetail(id: string): void;
    openEdit(id: string): void;
    openAdd(): void;
    openSearchHelp(texts: SearchHelpTexts, fields: readonly SearchHelpField[]): void;
    openShelfCustomize(opts: ShelfCustomizeOptions): void;
}

/** What a card asks of the sources: a missing cover, and the refreshes of its menu. */
export interface CardSources {
    /** A card without a cover came into view. */
    queueCover(id: string): void;
    refresh(id: string, what: "poster" | "rating"): Promise<RefreshOutcome>;
}

/** The multi-select as the views see it; the tab passes `selecting: false` until the selection exists. */
export interface SelectionHooks {
    selecting: boolean;
    isSelected(id: string): boolean;
    onToggle(id: string): void;
    onToggleMany(ids: readonly string[], on: boolean): void;
}
