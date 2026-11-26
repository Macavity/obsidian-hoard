import { EntryWriter, type EntryWrite, type EntryWriterSpec, type WriterEntries, type WriterFileManager, type WriterVault } from "../../../shared/storage/EntryWriter";
import type { Notify, YamlIO } from "../../../shared/storage/storageTypes";
import type { VaultLayout } from "../../../shared/storage/VaultLayout";
import { PROPS, entryToProps } from "../domain/entryProps";
import { WATCH_TYPES, type WatchEntry } from "../domain/model";
import { rewriteOwnProps } from "../domain/rewriteProps";
import { patchSeasons } from "../domain/seasonsPatch";

export type { SaveResult } from "../../../shared/storage/EntryWriter";

/** Write access to the watchlist notes; every write changes only what the edit changed. */
export type WatchlistWrite = EntryWrite<WatchEntry>;

/** How the watchlist's notes are written: `Seasons` is patched field by field, and a film's save never touches it. */
const WATCH_WRITER_SPEC: EntryWriterSpec<WatchEntry> = {
    folders: WATCH_TYPES,
    folderOf: (entry) => entry.type,
    toProps: entryToProps,
    dateModifiedProp: PROPS.dateModified,
    stamp: (_before, after, now) => ({ ...after, dateModified: now.toISOString() }),
    patchProp: (key, current, next, before, after) => (key === PROPS.seasons ? patchSeasons(current, before.seasons, after.seasons) : next),
    // a series that becomes a film keeps its seasons in the note, unread
    keptProps: (after) => (after.type === "Movie" ? [PROPS.seasons] : []),
    rewriteProps: (raw, entry, today) => rewriteOwnProps(raw, entry.id, entry.type, today),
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
