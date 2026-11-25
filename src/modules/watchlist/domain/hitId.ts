import type { SourceIds } from "./sourceKey";

const SEPARATOR = "|";

/** The id of a search hit in the add dialog: its source ids, so the form can ask for the details without a lookup table. */
export function hitIdOf(ids: SourceIds): string {
    return [ids.imdbId, ids.tmdbId, ids.malId].join(SEPARATOR);
}

const positive = (part: string | undefined): number => {
    const n = Number(part);
    return Number.isInteger(n) && n > 0 ? n : 0;
};

/** The source ids `hitIdOf` wrote; none for anything else. */
export function idsOfHitId(id: string): SourceIds {
    const [imdbId, tmdbId, malId] = id.split(SEPARATOR);
    if (tmdbId === undefined) return { imdbId: "", tmdbId: 0, malId: 0 };
    return { imdbId: imdbId ?? "", tmdbId: positive(tmdbId), malId: positive(malId) };
}
