import { type EntryWrite, EntryWriter, type EntryWriterSpec, type WriterEntries, type WriterFileManager, type WriterVault } from "../../../shared/storage/EntryWriter";
import type { Fm, Notify, YamlIO } from "../../../shared/storage/storageTypes";
import type { VaultLayout } from "../../../shared/storage/VaultLayout";
import { COMIC_PROPS, comicToProps } from "../domain/entryProps";
import { COMIC_FOLDER, type ComicEntry } from "../domain/model";
import { stampRead } from "../domain/progress";
import { patchVolumes } from "../domain/volumesPatch";

/** Derived for Bases, never read back. */
const DERIVED: readonly string[] = [COMIC_PROPS.progress, COMIC_PROPS.volumesRead, COMIC_PROPS.totalVolumes];

/** A value the note holds: null and an empty list count as none. */
const holds = (v: unknown): boolean => v !== undefined && v !== null && !(Array.isArray(v) && v.length === 0);

/**
 * Writes the derived counts again from what the reader made of the note. When the note holds a `Volumes` value the
 * reader could not read, the counts derived from it would be wrong and stay. Nothing else is touched.
 */
function rewriteDerived(raw: Fm, entry: ComicEntry, today: string): void {
    if (entry.volumes.length === 0 && holds(raw[COMIC_PROPS.volumes])) return;
    const props = comicToProps(entry, today);
    for (const key of DERIVED) if (key in props) raw[key] = props[key];
}

const COMICS_WRITER_SPEC: EntryWriterSpec<ComicEntry> = {
    folders: [COMIC_FOLDER],
    folderOf: () => COMIC_FOLDER,
    toProps: comicToProps,
    dateModifiedProp: COMIC_PROPS.dateModified,
    stamp: (before, after, now) => ({ ...stampRead(before, after, now), dateModified: now.toISOString() }),
    // a hand-added field in a volume object survives a tick
    patchProp: (key, current, next, before, after) => (key === COMIC_PROPS.volumes ? patchVolumes(current, before.volumes, after.volumes) : next),
    rewriteProps: rewriteDerived,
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
