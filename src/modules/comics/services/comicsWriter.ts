import { type EntryWrite, EntryWriter, type EntryWriterSpec, type WriterEntries, type WriterFileManager, type WriterVault } from "../../../shared/storage/EntryWriter";
import type { Notify, YamlIO } from "../../../shared/storage/storageTypes";
import type { VaultLayout } from "../../../shared/storage/VaultLayout";
import { COMIC_PROPS, comicToProps } from "../domain/entryProps";
import { rewriteComicProps } from "../domain/rewriteProps";
import { COMIC_FOLDER, type ComicEntry } from "../domain/model";
import { stampRead } from "../domain/progress";
import { patchVolumes } from "../domain/volumesPatch";

const COMICS_WRITER_SPEC: EntryWriterSpec<ComicEntry> = {
    folders: [COMIC_FOLDER],
    folderOf: () => COMIC_FOLDER,
    toProps: comicToProps,
    dateModifiedProp: COMIC_PROPS.dateModified,
    stamp: (before, after, now) => ({ ...stampRead(before, after, now), dateModified: now.toISOString() }),
    // a hand-added field in a volume object survives a tick
    patchProp: (key, current, next, before, after) => (key === COMIC_PROPS.volumes ? patchVolumes(current, before.volumes, after.volumes) : next),
    rewriteProps: (raw, entry, today) => rewriteComicProps(raw, entry.id, today),
};

/** The comics' writes as the rest of the app makes them. */
export type ComicsWrite = EntryWrite<ComicEntry>;

/** Writes the comic notes into the folder `Comics`; see `EntryWriter`. */
export class ComicsWriter extends EntryWriter<ComicEntry> {
    constructor(
        vault: WriterVault,
        fileManager: WriterFileManager,
        layout: () => VaultLayout,
        entries: WriterEntries<ComicEntry>,
        yaml: Pick<YamlIO, "stringify">,
        notify: Notify,
        ensureBase: () => Promise<void>,
        now?: () => Date,
    ) {
        super(vault, fileManager, layout, entries, COMICS_WRITER_SPEC, yaml, notify, ensureBase, now);
    }
}
