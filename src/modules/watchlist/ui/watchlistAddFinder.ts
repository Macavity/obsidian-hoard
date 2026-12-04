// The search side of the watchlist in the add dialog: searches the sources per kind and resolves pasted links.
// A hit carries the source's `MediaHit`; a resolved link also carries its details, so the form asks no second time.

import type { LookupResult } from "../../../shared/api/lookup";
import type { MediaDetails, MediaHit, MediaKind } from "../../../shared/api/mediaTypes";
import { t, type TranslationKey } from "../../../shared/i18n";
import { apiLabel } from "../../../shared/i18n/apiErrorText";
import type { AddFinder, AddHit, AddKind, AddSearch } from "../../add/exports";
import { isInLibrary } from "../domain/library";
import { parseTitleLink } from "../domain/titleLink";
import type { SourceGateway } from "../services/SourceGateway";
import type { WatchlistRead } from "../services/WatchlistReader";

/** What the creator of the watchlist starts from: the hit, and its details when a link already brought them. */
export interface MediaPayload {
    hit: MediaHit;
    details?: MediaDetails;
}

const KINDS: readonly MediaKind[] = ["anime", "series", "movie"];

/** The dialog hands the watchlist only its own kinds; the guard keeps a stray one from the sources and the form. */
export const isMediaKind = (kind: AddKind): kind is MediaKind => KINDS.some((k) => k === kind);

/** Why a link of ours led nowhere. */
const LINK_MESSAGES: Record<Exclude<LookupResult<unknown>["status"], "found">, TranslationKey> = {
    nokey: "add.link.noTmdbKey",
    notfound: "add.link.notFound",
    failed: "add.link.failed",
};

function metaOf(hit: MediaHit): string {
    const kind = t(`add.wizard.kindOne.${hit.kind}` satisfies TranslationKey);
    return hit.releaseDate ? `${kind} · ${hit.releaseDate}` : kind;
}

/** The finder of the watchlist, on the sources and the entries (for the "in library" mark). */
export function createWatchlistAddFinder(gateway: Pick<SourceGateway, "search" | "resolveLink">, entries: Pick<WatchlistRead, "list">): AddFinder<MediaPayload> {
    const toHit = (hit: MediaHit, payload: MediaPayload): AddHit<MediaPayload> => ({
        kind: hit.kind,
        title: hit.title,
        meta: metaOf(hit),
        ...(hit.posterUrl ? { thumbUrl: hit.posterUrl } : {}),
        inLibrary: isInLibrary(entries.list(), hit),
        payload,
    });

    return {
        kinds: KINDS,

        async search(kind, query): Promise<AddSearch<MediaPayload>> {
            if (!isMediaKind(kind)) return { hits: [] };
            const { hits, skipped } = await gateway.search(kind, query);
            const answer: AddSearch<MediaPayload> = { hits: hits.map((hit) => toHit(hit, { hit })) };
            if (skipped.length > 0) answer.note = t("add.skipped", { sources: skipped.map(apiLabel).join(", ") });
            return answer;
        },

        async resolveUrl(text) {
            const link = parseTitleLink(text);
            if (!link) return null;
            const result = await gateway.resolveLink(link);
            if (result.status !== "found") return { message: t(LINK_MESSAGES[result.status]) };
            return toHit(result.value, { hit: result.value, details: result.value });
        },
    };
}
