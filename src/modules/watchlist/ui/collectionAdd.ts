// Adding the missing parts of a collection: one details request per part, then a new film to watch.

import { FAILED, type LookupResult } from "../../../shared/api/lookup";
import type { MediaDetails } from "../../../shared/api/mediaTypes";
import type { SettingsRead } from "../../settings/exports";
import type { CollectionPart } from "../domain/collectionMatch";
import { type EntryDraft, newEntry } from "../domain/newEntry";
import type { SourceGateway } from "../services/SourceGateway";
import type { SourceRefreshService } from "../services/SourceRefreshService";
import type { WatchlistWrite } from "../services/WatchlistWriter";
import { defaultPriority } from "./AddForm";
import type { AddSettings } from "./watchlistAddProvider";

export interface PartsAdded {
    added: number;
    failed: number;
}

/** Adds `parts` one after the other; `onProgress(current, total)` runs before each, counting from 1. */
export type AddParts = (parts: readonly CollectionPart[], onProgress: (current: number, total: number) => void) => Promise<PartsAdded>;

/** The note fields of a part: ids, cover, runtime, release date and link; the rest of the details goes to the cache. */
function draftOf(part: CollectionPart, d: MediaDetails, settings: AddSettings): EntryDraft {
    return {
        name: d.title || part.title,
        type: "Movie",
        status: "Plan to watch",
        priority: defaultPriority(settings.priorities),
        imdbId: d.imdbId,
        tmdbId: part.tmdbId,
        cover: d.posterUrl || part.posterUrl,
        runtime: d.runtime,
        releaseDate: d.releaseDate || part.releaseDate,
        url: d.url,
    };
}

function settled(request: Promise<LookupResult<MediaDetails>>): Promise<LookupResult<MediaDetails>> {
    return request.catch((e: unknown) => {
        console.error("[Hoard] could not fetch the details of a collection part", e);
        return FAILED;
    });
}

/**
 * The adder of the collection dialog. A part whose details cannot be fetched, or whose note cannot be written, counts
 * as failed; a part added with source data that the cache does not keep still counts as added.
 */
export function createPartAdder(
    gateway: Pick<SourceGateway, "details">,
    writer: Pick<WatchlistWrite, "create">,
    refresh: Pick<SourceRefreshService, "adopt">,
    settings: Pick<SettingsRead<AddSettings>, "get">,
    now: () => Date = () => new Date(),
): AddParts {
    const addOne = async (part: CollectionPart): Promise<boolean> => {
        const result = await settled(gateway.details("movie", { imdbId: "", tmdbId: part.tmdbId, malId: 0 }));
        if (result.status !== "found") return false;
        const s = settings.get();
        const id = await writer.create(newEntry(draftOf(part, result.value, s), s, now()));
        if (id === null) return false;
        await refresh.adopt(id, result.value).catch((e: unknown) => console.error("[Hoard] could not keep the source data", e));
        return true;
    };
    return async (parts, onProgress) => {
        const done: PartsAdded = { added: 0, failed: 0 };
        for (const [i, part] of parts.entries()) {
            onProgress(i + 1, parts.length);
            if (await addOne(part)) done.added++;
            else done.failed++;
        }
        return done;
    };
}
