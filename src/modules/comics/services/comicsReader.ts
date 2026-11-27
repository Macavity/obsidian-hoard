import { type EntryRead, EntryReader, type ReaderCache, type ReaderVault } from "../../../shared/services/EntryReader";
import type { VaultLayout } from "../../../shared/storage/VaultLayout";
import { comicFromProps } from "../domain/entryProps";
import { COMIC_FOLDER, type ComicEntry } from "../domain/model";

/** The comics as the rest of the app reads them. */
export type ComicsRead = EntryRead<ComicEntry>;

/** Reads and holds the comics of the folder `Comics` and follows the vault; see `EntryReader`. */
export class ComicsReader extends EntryReader<ComicEntry, typeof COMIC_FOLDER> {
    constructor(vault: ReaderVault, metadataCache: ReaderCache, layout: () => VaultLayout) {
        super(vault, metadataCache, layout, [COMIC_FOLDER], (id, _type, props) => comicFromProps(id, props));
    }
}
