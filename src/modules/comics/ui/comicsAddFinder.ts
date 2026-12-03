// The search side of the comics' add dialog: searches Tenrai, Comic Vine and Wikidata at once and resolves pasted
// comic links. A hit carries the comic and, for a resolved link, the sources' answer; nothing is kept here.

import type { ComicHit } from "../../../shared/api/comicTypes";
import { t, type TranslationKey } from "../../../shared/i18n";
import type { AddFinder, AddHit, AddSearch } from "../../add/exports";
import { parseComicLink } from "../domain/comicLink";
import { comicInLibrary } from "../domain/library";
import { composeComic } from "../domain/ranking";
import type { ComicSourceData } from "../domain/sourceData";
import { SOURCE_NAMES } from "../domain/sourceLinks";
import type { ComicGateway, ComicLinkResult } from "../services/ComicGateway";
import type { ComicsRead } from "../services/comicsReader";

/** A hit's payload: the hit, and the sources' answer when a resolved link brought it already. */
export interface ComicPayload {
    hit: ComicHit;
    data?: ComicSourceData;
}

export interface ComicsFinderParts {
    entries: Pick<ComicsRead, "list">;
    gateway: Pick<ComicGateway, "search" | "resolveLink">;
}

/** Why a comic link led nowhere. */
const LINK_MESSAGES: Record<Exclude<ComicLinkResult["status"], "found">, TranslationKey> = {
    nomal: "comics.addSources.link.noMal",
    nokey: "comics.addSources.link.noComicVineKey",
    notfound: "add.link.notFound",
    failed: "add.link.failed",
};

/** Authors, year and the source's name. */
const metaOf = (h: ComicHit): string => [h.authors.slice(0, 2).join(", "), h.year, SOURCE_NAMES[h.source]].filter((part) => part !== "").join(" · ");

/** The add finder of the comics: kind "comic". */
export function createComicsAddFinder(parts: ComicsFinderParts): AddFinder<ComicPayload> {
    const toHit = (h: ComicHit, data?: ComicSourceData): AddHit<ComicPayload> => ({
        kind: "comic",
        title: h.title,
        meta: metaOf(h),
        ...(h.coverUrl ? { thumbUrl: h.coverUrl } : {}),
        inLibrary: comicInLibrary(parts.entries.list(), h),
        payload: data ? { hit: h, data } : { hit: h },
    });

    return {
        kinds: ["comic"],

        async search(_kind, query): Promise<AddSearch<ComicPayload>> {
            const { hits, skipped } = await parts.gateway.search(query);
            const answer: AddSearch<ComicPayload> = { hits: hits.map((h) => toHit(h)) };
            if (skipped.length > 0) answer.note = t("comics.addSources.skipped", { sources: skipped.map((s) => SOURCE_NAMES[s]).join(", ") });
            return answer;
        },

        async resolveUrl(text) {
            const link = parseComicLink(text);
            if (!link) return null;
            const result = await parts.gateway.resolveLink(link);
            if (result.status !== "found") return { message: t(LINK_MESSAGES[result.status]) };
            return toHit(result.value, composeComic({ [result.value.source]: result.value }));
        },
    };
}
