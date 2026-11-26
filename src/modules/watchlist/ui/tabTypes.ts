// What the watchlist tab and its views are given from outside, and the hooks they share.

import type { SearchHelpField, SearchHelpTexts } from "../../../design-system/SearchHelpModal";
import type { ShelfCustomizeOptions } from "../../../design-system/ShelfCustomizeModal";
import type { ReadonlySettings } from "../../settings/exports";
import type { WatchStatus } from "../domain/model";
import type { BulkResult } from "../services/bulkActions";
import type { RefreshOutcome } from "../services/SourceRefreshService";
import type { RowSettings } from "./rowModel";

/** The settings the tab reads. */
export type TabSettings = RowSettings & Pick<ReadonlySettings, "cardSize" | "cardSizePhone" | "cardTextStyle">;

/** Where a card, a row and the toolbar lead; the wiring binds the dialogs to the app. */
export interface WatchlistOpeners {
    openDetail(id: string): void;
    openEdit(id: string): void;
    /** Flips the favourite of the entry; a failed save shows a notice. */
    toggleFavorite(id: string): void;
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

/** The multi-select as the views see it: a click toggles one title, a shelf header box all of its titles. */
export interface SelectionHooks {
    selecting: boolean;
    selected: ReadonlySet<string>;
    onToggle(id: string): void;
    onToggleMany(ids: readonly string[], on: boolean): void;
}

/** The actions on a selection; the wiring binds them to the confirm dialog and the writer. */
export interface TabBulk {
    /** Asks before `count` titles are deleted, `hidden` of them hidden by the search or filter; true for yes. */
    confirmDelete(count: number, hidden: number): Promise<boolean>;
    remove(ids: readonly string[]): Promise<BulkResult>;
    setStatus(ids: readonly string[], status: WatchStatus): Promise<BulkResult>;
}
