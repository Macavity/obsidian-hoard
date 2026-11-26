import { httpsOrEmpty } from "../../../shared/api/httpsUrl";
import type { RatingKind } from "../../../shared/api/mediaTypes";
import type { WatchEntry } from "./model";
import type { SourceData } from "./sourceData";

/** A name as shown; `manual` = added by hand, so the user can remove it. */
export interface Credit {
    name: string;
    manual: boolean;
}

/** `note` = the user's own community rating, which replaces all source badges. */
export interface ShownRating {
    label: RatingKind | "note";
    value: number;
    votes: number;
}

/** The note's override when it holds a name, else the cache. */
const pick = (override: readonly string[], cached: readonly string[] | undefined): readonly string[] =>
    override.length > 0 ? override : (cached ?? []);

/** Credits in order, blank names and repeats (case ignored) dropped. */
function uniqueCredits(credits: readonly Credit[]): Credit[] {
    const seen = new Set<string>();
    const out: Credit[] = [];
    for (const credit of credits) {
        const name = credit.name.trim();
        const key = name.toLowerCase();
        if (!name || seen.has(key)) continue;
        seen.add(key);
        out.push({ name, manual: credit.manual });
    }
    return out;
}

function credits(base: readonly string[], added: readonly string[]): Credit[] {
    return uniqueCredits([
        ...base.map((name) => ({ name, manual: false })),
        ...added.map((name) => ({ name, manual: true })),
    ]);
}

/** Director, cast and studio as shown: override ?? cache, then hand-added names, each name once. */
export function shownCredits(
    e: Pick<WatchEntry, "director" | "cast" | "studio" | "addedDirector" | "addedCast">,
    data?: SourceData,
): { director: Credit[]; cast: Credit[]; studio: string[] } {
    return {
        director: credits(pick(e.director, data?.director), e.addedDirector),
        cast: credits(pick(e.cast, data?.cast), e.addedCast),
        studio: credits(pick(e.studio, data?.studio), []).map((c) => c.name),
    };
}

/** The trailer link to open: override ?? cache, and only an https link; '' for none. */
export function shownTrailer(e: Pick<WatchEntry, "trailer">, data?: SourceData): string {
    return httpsOrEmpty(e.trailer || data?.trailer);
}

const RATING_ORDER: readonly RatingKind[] = ["imdb", "rt", "mal"];

/** The rating badges: the note's community rating alone when set, else the cached ratings that hold a value. */
export function shownRatings(e: Pick<WatchEntry, "communityRating">, data?: SourceData): ShownRating[] {
    if (e.communityRating > 0) return [{ label: "note", value: e.communityRating, votes: 0 }];
    const ratings = data?.ratings ?? [];
    return RATING_ORDER.flatMap((kind) => {
        const rating = ratings.find((r) => r.kind === kind && r.value > 0);
        return rating ? [{ label: kind, value: rating.value, votes: rating.votes }] : [];
    });
}
