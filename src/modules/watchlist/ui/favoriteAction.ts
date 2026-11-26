// The favourite toggle of a card menu: saves without the `Date Modified` stamp, a failure shows a notice.

import { Notice } from "obsidian";
import { t } from "../../../shared/i18n";
import { withFavorite } from "../domain/entryEdit";
import type { WatchlistRead } from "../services/WatchlistReader";
import type { WatchlistWrite } from "../services/WatchlistWriter";

/** Flips the favourite of entry `id`; nothing for an entry that is gone. */
export function toggleFavorite(id: string, entries: Pick<WatchlistRead, "get">, writer: Pick<WatchlistWrite, "saveQuiet">, now: () => Date): void {
    const before = entries.get(id);
    if (!before) return;
    const failed = (): void => void new Notice(t("notices.favorite.failed"));
    writer
        .saveQuiet(before, withFavorite(before, !before.favorite, now()))
        .then((result) => {
            if (!result.ok) failed();
        })
        .catch((error: unknown) => {
            console.error("[Hoard] could not save the favorite", error);
            failed();
        });
}
