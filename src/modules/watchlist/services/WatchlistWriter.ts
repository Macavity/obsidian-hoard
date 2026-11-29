import { EntryWriter, type EntryWrite, type EntryWriterSpec, type WriterEntries, type WriterFileManager, type WriterVault } from "../../../shared/storage/EntryWriter";
import type { Notify, YamlIO } from "../../../shared/storage/storageTypes";
import type { VaultLayout } from "../../../shared/storage/VaultLayout";
import { applyHistory, formatHistoryLine, readHistory, rebaseHistory } from "../../../shared/domain/history";
import { PROPS, entryToProps } from "../domain/entryProps";
import { watchHistoryOf } from "../domain/history";
import { WATCH_TYPES, type WatchEntry } from "../domain/model";
import { patchSeasons } from "../domain/seasonsPatch";

/** Write access to the watchlist notes; every write changes only what the edit changed. */
export type WatchlistWrite = EntryWrite<WatchEntry>;

/** How the watchlist's notes are written: `Seasons` is patched field by field, and a film's save never touches it. */
const WATCH_WRITER_SPEC: EntryWriterSpec<WatchEntry> = {
    folders: WATCH_TYPES,
    folderOf: (entry) => entry.type,
    toProps: entryToProps,
    dateModifiedProp: PROPS.dateModified,
    stamp: (before, after, now) => ({
        ...after,
        dateModified: now.toISOString(),
        history: readHistory(applyHistory(before.history.map(formatHistoryLine), watchHistoryOf(before, after), now)),
    }),
    patchProp: (key, current, next, before, after) => {
        if (key === PROPS.seasons) return next === undefined ? undefined : patchSeasons(current, before.seasons, after.seasons);
        // the edit's own lines replayed onto the note, so lines synced in meanwhile stay
        if (key === PROPS.history) return rebaseHistory(current, before.history.map(formatHistoryLine), Array.isArray(next) ? next : []);
        return next;
    },
    // a series that becomes a film keeps its seasons in the note, unread
    keptProps: (after) => (after.type === "Movie" ? [PROPS.seasons] : []),
};

/** Writes the notes of the watchlist entries; see `EntryWriter`. */
export class WatchlistWriter extends EntryWriter<WatchEntry> {
    constructor(
        vault: WriterVault,
        fileManager: WriterFileManager,
        layout: () => VaultLayout,
        entries: WriterEntries<WatchEntry>,
        yaml: Pick<YamlIO, "stringify">,
        notify: Notify,
        ensureBase: () => Promise<void>,
        now?: () => Date,
    ) {
        super(vault, fileManager, layout, entries, WATCH_WRITER_SPEC, yaml, notify, ensureBase, now);
    }
}
