import { EntryReader, type EntryRead, type ReaderCache, type ReaderVault } from "../../../shared/services/EntryReader";
import type { VaultLayout } from "../../../shared/storage/VaultLayout";
import { entryFromProps } from "../domain/entryProps";
import { WATCH_TYPES, type WatchEntry, type WatchType } from "../domain/model";

/** Read access to the watchlist entries; what the UI and other services depend on. */
export type WatchlistRead = EntryRead<WatchEntry>;

/** Reads and holds the entries of the type folders `Movie`, `Series` and `Anime` and follows the vault. */
export class WatchlistReader extends EntryReader<WatchEntry, WatchType> {
    constructor(vault: ReaderVault, metadataCache: ReaderCache, layout: () => VaultLayout) {
        super(vault, metadataCache, layout, WATCH_TYPES, entryFromProps);
    }
}
