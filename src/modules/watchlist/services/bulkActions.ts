// The watchlist's status change on a multi-select; removing and the counting live in the shared bulk actions.

import { type BulkResult, changeMany } from "../../../shared/services/bulkActions";
import type { WatchStatus } from "../domain/model";
import { changeStatus } from "../domain/progress";
import type { WatchlistRead } from "./WatchlistReader";
import type { WatchlistWrite } from "./WatchlistWriter";

/** Sets `status` on every entry of `ids` the way a single status change does; an entry that is gone counts as failed. */
export function setStatusMany(
    ids: readonly string[],
    status: WatchStatus,
    read: Pick<WatchlistRead, "get">,
    writer: Pick<WatchlistWrite, "save">,
    now: () => Date,
): Promise<BulkResult> {
    return changeMany(ids, (e, at) => changeStatus(e, status, at), { read, writer }, now);
}
