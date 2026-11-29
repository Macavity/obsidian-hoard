import { type EntryWrite, EntryWriter, type EntryWriterSpec, type WriterEntries, type WriterFileManager, type WriterVault } from "../../../shared/storage/EntryWriter";
import type { Notify, YamlIO } from "../../../shared/storage/storageTypes";
import type { VaultLayout } from "../../../shared/storage/VaultLayout";
import { applyHistory, formatHistoryLine, readHistory, rebaseHistory } from "../../../shared/domain/history";
import { COMIC_PROPS, comicToProps } from "../domain/entryProps";
import { COMIC_FOLDER, type ComicEntry } from "../domain/model";
import { comicHistoryOf } from "../domain/history";
import { stampRead } from "../domain/progress";
import { patchVolumes } from "../domain/volumesPatch";

const COMICS_WRITER_SPEC: EntryWriterSpec<ComicEntry> = {
    folders: [COMIC_FOLDER],
    folderOf: () => COMIC_FOLDER,
    toProps: comicToProps,
    dateModifiedProp: COMIC_PROPS.dateModified,
    stamp: (before, after, now) => ({
        ...stampRead(before, after, now),
        dateModified: now.toISOString(),
        history: readHistory(applyHistory(before.history.map(formatHistoryLine), comicHistoryOf(before, after), now)),
    }),
    // a hand-added field in a volume object survives a tick; history lines synced into the note survive an edit
    patchProp: (key, current, next, before, after) => {
        if (key === COMIC_PROPS.volumes) return next === undefined ? undefined : patchVolumes(current, before.volumes, after.volumes);
        if (key === COMIC_PROPS.history) return rebaseHistory(current, before.history.map(formatHistoryLine), Array.isArray(next) ? next : []);
        return next;
    },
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
