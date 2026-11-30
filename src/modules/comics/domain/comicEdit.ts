import type { ComicDraft } from "./newComic";
import type { ComicEntry } from "./model";
import { boundedRead, toChapterMode, toVolumeMode, trackingMode } from "./progress";
import { withReleaseDate } from "./release";

/** The draft the edit form starts from: the entry as it is. An unknown status is kept as written. */
export function draftOf(e: ComicEntry): ComicDraft {
    return {
        name: e.name,
        author: [...e.author],
        category: [...e.category],
        platform: [...e.platform],
        status: e.status,
        rating: e.rating,
        mode: trackingMode(e),
        chaptersRead: e.chaptersRead,
        totalChapters: e.totalChapters,
        volumeCount: e.volumes.length,
        cover: e.cover,
        url: e.url,
        dateStarted: e.dateStarted,
        releaseDate: e.releaseDate,
        malId: e.malId,
        comicVineId: e.comicVineId,
        wikidataId: e.wikidataId,
        totalsLocked: e.totalsLocked,
    };
}

const DRAFT_KEYS: readonly (keyof ComicDraft)[] = ["name", "author", "category", "platform", "status", "rating", "mode", "chaptersRead", "totalChapters", "volumeCount", "cover", "url", "dateStarted", "releaseDate", "malId", "comicVineId", "wikidataId", "totalsLocked"];

/**
 * The draft an edit applies: only the fields the user changed since the form opened with `opened`, everything else
 * as `before` holds it now, so a change made elsewhere meanwhile (a source refresh, a sync) stays.
 */
export function changedOnly(before: ComicEntry, opened: ComicDraft, draft: ComicDraft): ComicDraft {
    const out: ComicDraft = draftOf(before);
    for (const key of DRAFT_KEYS) if (JSON.stringify(draft[key]) !== JSON.stringify(opened[key])) Object.assign(out, { [key]: draft[key] });
    return out;
}

/** True when the draft takes the volumes away: a comic with volumes switched to chapters. */
export function losesVolumes(before: ComicEntry, draft: ComicDraft): boolean {
    return trackingMode(before) === "volumes" && draft.mode === "chapters";
}

/** The mode switch: volumes are created or removed, the chapter counter stays; a comic already in the mode is left alone. */
function withMode(e: ComicEntry, draft: ComicDraft): ComicEntry {
    const mode = trackingMode(e);
    if (draft.mode === "volumes" && mode === "chapters") return toVolumeMode(e, draft.volumeCount);
    if (draft.mode === "chapters" && mode === "volumes") return toChapterMode(e);
    return e;
}

/**
 * The entry after an edit, applied to `before` (the entry as it is when the save runs): the fields of the draft
 * replace theirs, everything the form does not show stays. A release date that changed to a future one sets
 * To be released (the date wins over a status picked in the same edit); one that did not change never touches the status.
 */
export function applyEdit(before: ComicEntry, draft: ComicDraft, today: string): ComicEntry {
    // volumes keep their own count; the chapter counter of a comic that stays in volume mode is not on the form
    const keepChapters = trackingMode(before) === "volumes" && draft.mode === "volumes";
    const edited: ComicEntry = {
        ...before,
        name: draft.name,
        author: draft.author,
        category: draft.category,
        platform: draft.platform,
        status: draft.status,
        rating: draft.rating,
        cover: draft.cover,
        url: draft.url,
        dateStarted: draft.dateStarted,
        malId: draft.malId,
        comicVineId: draft.comicVineId,
        wikidataId: draft.wikidataId,
        totalsLocked: draft.totalsLocked,
        ...(keepChapters ? {} : { chaptersRead: boundedRead(draft.chaptersRead, draft.totalChapters), totalChapters: draft.totalChapters }),
    };
    const moded = withMode(edited, draft);
    return draft.releaseDate === before.releaseDate ? moded : withReleaseDate(moded, draft.releaseDate, today);
}
