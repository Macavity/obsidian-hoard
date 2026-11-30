import { type EntryRead, EntryReader, type ReaderCache, type ReaderVault } from "../../../shared/services/EntryReader";
import type { VaultLayout } from "../../../shared/storage/VaultLayout";
import { bookFromProps } from "../domain/entryProps";
import { BOOK_FOLDER, type BookEntry } from "../domain/model";

/** The books as the rest of the app reads them. */
export type BooksRead = EntryRead<BookEntry>;

/** Reads and holds the books of the folder `Books` and follows the vault; see `EntryReader`. */
export class BooksReader extends EntryReader<BookEntry, typeof BOOK_FOLDER> {
    constructor(vault: ReaderVault, metadataCache: ReaderCache, layout: () => VaultLayout) {
        super(vault, metadataCache, layout, [BOOK_FOLDER], (id, _type, props) => bookFromProps(id, props));
    }
}
