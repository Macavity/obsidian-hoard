// The parts of a TMDB collection set against the library: which films are there and which are missing.

import type { TmdbCollection } from "../../../shared/api/tmdbApi";
import { titleKey } from "../../../shared/domain/titleKey";
import type { WatchEntry } from "./model";
import { idsOf } from "./sourceKey";

/** One film of a collection; `ownedId` is the entry that holds it, null when it is missing. */
export interface CollectionPart {
    tmdbId: number;
    title: string;
    releaseDate: string;
    posterUrl: string;
    ownedId: string | null;
}

type TmdbPart = TmdbCollection["parts"][number];

const YEAR = /^(\d{4})/;

const yearOf = (date: string): string => YEAR.exec(date)?.[1] ?? "";

/** Release date ascending, undated last; ties and undated ones by title. */
function byRelease(a: TmdbPart, b: TmdbPart): number {
    if (a.releaseDate !== b.releaseDate) {
        if (!a.releaseDate) return 1;
        if (!b.releaseDate) return -1;
        return a.releaseDate < b.releaseDate ? -1 : 1;
    }
    return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
}

/** A film with a TMDB id is that film only; one without matches by title, and by year when both have one. */
function holds(entry: WatchEntry, part: TmdbPart): boolean {
    const tmdbId = idsOf(entry).tmdbId;
    if (tmdbId) return tmdbId === part.tmdbId;
    const title = titleKey(part.title);
    if (title === "" || titleKey(entry.name) !== title) return false;
    const [a, b] = [yearOf(entry.releaseDate), yearOf(part.releaseDate)];
    return a === "" || b === "" || a === b;
}

/** The parts oldest first, each with the film of the library that holds it; only films count. */
export function matchCollection(parts: TmdbCollection["parts"], entries: readonly WatchEntry[]): CollectionPart[] {
    const movies = entries.filter((e) => e.type === "Movie");
    return [...parts].sort(byRelease).map((p) => ({ ...p, ownedId: movies.find((e) => holds(e, p))?.id ?? null }));
}

/** How many parts the library does not hold. */
export function countMissing(parts: readonly CollectionPart[]): number {
    return parts.filter((p) => p.ownedId === null).length;
}
