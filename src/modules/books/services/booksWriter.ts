import { type EntryWrite, EntryWriter, type EntryWriterSpec, type WriterEntries, type WriterFileManager, type WriterVault } from "../../../shared/storage/EntryWriter";
import type { Notify, YamlIO } from "../../../shared/storage/storageTypes";
import type { VaultLayout } from "../../../shared/storage/VaultLayout";
import { applyHistory, formatHistoryLine, readHistory, rebaseHistory } from "../../../shared/domain/history";
import { BOOK_PROPS, bookToProps } from "../domain/entryProps";
import { BOOK_FOLDER, type BookEntry } from "../domain/model";
import { bookHistoryOf } from "../domain/history";
import { stampProgress } from "../../../shared/domain/progress";

const BOOKS_WRITER_SPEC: EntryWriterSpec<BookEntry> = {
    folders: [BOOK_FOLDER],
    folderOf: () => BOOK_FOLDER,
    toProps: bookToProps,
    dateModifiedProp: BOOK_PROPS.dateModified,
    stamp: (before, after, now) => ({
        ...stampProgress("lastRead", before, after, after.pagesRead > before.pagesRead, now),
        dateModified: now.toISOString(),
        history: readHistory(applyHistory(before.history.map(formatHistoryLine), bookHistoryOf(before, after), now)),
    }),
    // history lines synced into the note survive an edit
    patchProp: (key, current, next, before) =>
        key === BOOK_PROPS.history ? rebaseHistory(current, before.history.map(formatHistoryLine), Array.isArray(next) ? next : []) : next,
};

/** The books' writes as the rest of the app makes them. */
export type BooksWrite = EntryWrite<BookEntry>;

/** Writes the book notes into the folder `Books`; see `EntryWriter`. */
export class BooksWriter extends EntryWriter<BookEntry> {
    constructor(
        vault: WriterVault,
        fileManager: WriterFileManager,
        layout: () => VaultLayout,
        entries: WriterEntries<BookEntry>,
        yaml: Pick<YamlIO, "stringify">,
        notify: Notify,
        ensureBase: () => Promise<void>,
        now?: () => Date,
    ) {
        super(vault, fileManager, layout, entries, BOOKS_WRITER_SPEC, yaml, notify, ensureBase, now);
    }
}
