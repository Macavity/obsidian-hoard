// The favourite toggle of a card menu, for an entry of any owner: saves without the `Date Modified` stamp, a failure
// shows a notice.

import { Notice } from "obsidian";
import { type EntryBase, withFavorite } from "../shared/domain/entry";
import { t } from "../shared/i18n";

/** Flips the favourite of entry `id`; nothing for an entry that is gone. */
export function toggleFavorite<E extends EntryBase>(
    id: string,
    entries: { get(id: string): E | undefined },
    writer: { saveQuiet(before: E, after: E): Promise<{ ok: boolean }> },
    now: () => Date,
): void {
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
