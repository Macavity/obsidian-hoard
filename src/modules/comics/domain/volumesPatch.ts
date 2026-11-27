import { type ListCodec, patchList } from "../../../shared/util/patchList";
import { readVolume, volumeToProps } from "./entryProps";
import type { Volume } from "./model";

const VOLUMES: ListCodec<Volume> = { readable: (raw) => readVolume(raw) !== undefined, toProps: volumeToProps };

/**
 * The `Volumes` value of a note after an edit from `before` to `after`: field by field on the note's own volume
 * objects, see `patchList`, so a field the plugin does not know survives a tick.
 */
export function patchVolumes(raw: unknown, before: readonly Volume[], after: readonly Volume[]): unknown[] {
    return patchList(raw, before, after, VOLUMES);
}
