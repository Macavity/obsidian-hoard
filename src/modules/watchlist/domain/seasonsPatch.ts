import { type ListCodec, patchList } from "../../../shared/util/patchList";
import { readSeason, seasonToProps } from "./entryProps";
import type { Season } from "./model";

const SEASONS: ListCodec<Season> = { readable: (raw) => readSeason(raw) !== undefined, toProps: seasonToProps };

/**
 * The `Seasons` value of a note after an edit from `before` to `after`: field by field on the note's own season
 * objects, see `patchList`. A note whose list does not match `before` (none, implied by `Total Episodes`, or
 * unreadable as a whole) gets the full list of `after`.
 */
export function patchSeasons(raw: unknown, before: readonly Season[], after: readonly Season[]): unknown[] {
    return patchList(raw, before, after, SEASONS);
}
