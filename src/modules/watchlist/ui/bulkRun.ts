// The actions of the selection's action bar as the tab runs them: the question first, then one notice with the
// numbers and the names of the failed notes; a failure is never silent, and never a notice per note.

import { Notice } from "obsidian";
import { t } from "../../../shared/i18n";
import { failedNotes } from "../../../shared/i18n/failedNotes";
import { labelFor } from "../../../shared/i18n/labels";
import type { WatchStatus } from "../domain/model";
import type { BulkResult } from "../services/bulkActions";
import type { TabBulk } from "./tabTypes";

/** Deletes the selection after the question, which names the `hidden` ones; false when it was declined. */
export async function deleteSelected(ids: readonly string[], hidden: number, bulk: TabBulk): Promise<boolean> {
    if (ids.length === 0 || !(await bulk.confirmDelete(ids.length, hidden))) return false;
    const { done, failed, failedIds }: BulkResult = await bulk.remove(ids);
    new Notice(failed > 0 ? t("notices.bulk.removeFailed", { done, failed, names: failedNotes(failedIds) }) : t("notices.bulk.removed", { count: done }));
    return true;
}

/** Sets `status` on the selection. */
export async function setStatusSelected(ids: readonly string[], status: WatchStatus, bulk: TabBulk): Promise<void> {
    if (ids.length === 0) return;
    const { done, failed, failedIds } = await bulk.setStatus(ids, status);
    const label = labelFor("status", status);
    new Notice(
        failed > 0
            ? t("notices.bulk.statusFailed", { status: label, done, failed, names: failedNotes(failedIds) })
            : t("notices.bulk.statusSet", { status: label, count: done }),
    );
}
