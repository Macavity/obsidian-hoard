// The actions of a list tab's action bar as the tab runs them: the question first, then one notice with the
// numbers and the names of the failed notes; a failure is never silent, and never a notice per note.

import { Notice } from "obsidian";
import type { BulkResult } from "../shared/services/bulkActions";
import type { ListChromeTexts } from "./listTexts";

/** The actions on a selection; the wiring binds them to the confirm dialog and the writer. */
export interface ListBulk {
    /** Asks before `count` titles are deleted, `hidden` of them hidden by the search or filter; true for yes. */
    confirmDelete(count: number, hidden: number): Promise<boolean>;
    remove(ids: readonly string[]): Promise<BulkResult>;
    setStatus(ids: readonly string[], status: string): Promise<BulkResult>;
}

/** Deletes the selection after the question, which names the `hidden` ones; false when it was declined. */
export async function deleteSelected(ids: readonly string[], hidden: number, bulk: ListBulk, texts: Pick<ListChromeTexts, "removed">): Promise<boolean> {
    if (ids.length === 0 || !(await bulk.confirmDelete(ids.length, hidden))) return false;
    new Notice(texts.removed(await bulk.remove(ids)));
    return true;
}

/** Sets `status` (shown as `label`) on the selection. */
export async function setStatusSelected(
    ids: readonly string[],
    status: { value: string; label: string },
    bulk: ListBulk,
    texts: Pick<ListChromeTexts, "statusSet">,
): Promise<void> {
    if (ids.length === 0) return;
    new Notice(texts.statusSet(status.label, await bulk.setStatus(ids, status.value)));
}
