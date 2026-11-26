// The comics' side of the add dialog: searches Tenrai, Comic Vine and Wikidata at once, resolves pasted comic links
// and saves the picked comic, or one by hand, as a note in Comics/; the sources' answer goes to the cache.

import { Notice } from "obsidian";
import type { ComicHit } from "../../../shared/api/comicTypes";
import { found, type LookupResult } from "../../../shared/api/lookup";
import { t, type TranslationKey } from "../../../shared/i18n";
import { usedCategories, usedNames } from "../../../shared/listing/category";
import type { AddDone, AddFormContext, AddFormHandle, AddHit, AddProvider, AddSearch } from "../../add/exports";
import type { ReadonlySettings, SettingsRead } from "../../settings/exports";
import { parseComicLink } from "../domain/comicLink";
import { comicInLibrary } from "../domain/library";
import { blankDraft, type ComicDraft, newComic } from "../domain/newComic";
import { composeComic } from "../domain/ranking";
import type { ComicSourceData } from "../domain/sourceData";
import { SOURCE_NAMES } from "../domain/sourceLinks";
import type { ComicGateway, ComicLinkResult } from "../services/ComicGateway";
import type { ComicRefreshService } from "../services/ComicRefreshService";
import type { ComicsRead } from "../services/comicsReader";
import type { ComicsWrite } from "../services/comicsWriter";
import { type ComicFormSettings, mountComicForm } from "./ComicForm";
import { mountComicHitForm } from "./ComicHitForm";

/** The settings adding a comic reads: those of the form, and the category per source kind. */
export type ComicAddSettings = ComicFormSettings & Pick<ReadonlySettings, "sourceKindCategories">;

/** The sources behind the search, the links and step 2. */
export interface ComicAddSources {
    gateway: Pick<ComicGateway, "search" | "details" | "resolveLink">;
    refresh: Pick<ComicRefreshService, "adopt">;
}

export interface ComicsAddParts {
    entries: Pick<ComicsRead, "list">;
    writer: Pick<ComicsWrite, "create" | "nameTaken">;
    settings: Pick<SettingsRead<ComicAddSettings>, "get">;
    sources: ComicAddSources;
    isPhone: () => boolean;
    now?: () => Date;
}

/** Why a comic link led nowhere. */
const LINK_MESSAGES: Record<Exclude<ComicLinkResult["status"], "found">, TranslationKey> = {
    nomal: "comics.addSources.link.noMal",
    nokey: "comics.addSources.link.noComicVineKey",
    notfound: "add.link.notFound",
    failed: "add.link.failed",
};

/** A picked hit: the hit, and the sources' answer when a resolved link brought it already. */
interface Picked {
    hit: ComicHit;
    data?: ComicSourceData;
}

const hitIdOf = (h: ComicHit): string => `${h.source}:${h.source === "tenrai" ? h.malId : h.source === "comicvine" ? h.comicVineId : h.wikidataId}`;

/** Authors, year and the source's name. */
const metaOf = (h: ComicHit): string => [h.authors.slice(0, 2).join(", "), h.year, SOURCE_NAMES[h.source]].filter((part) => part !== "").join(" · ");

/** The add provider of the comics: kind "comic". */
export function createComicsAddProvider(parts: ComicsAddParts): AddProvider {
    const now = parts.now ?? ((): Date => new Date());
    const { gateway, refresh } = parts.sources;
    /** The hits shown last, by id, so step 2 knows the picked hit's ids and whatever a resolved link brought. */
    const picked = new Map<string, Picked>();

    const toHit = (h: ComicHit, data?: ComicSourceData): AddHit => {
        const id = hitIdOf(h);
        picked.set(id, data ? { hit: h, data } : { hit: h });
        return { kind: "comic", id, title: h.title, meta: metaOf(h), ...(h.coverUrl ? { thumbUrl: h.coverUrl } : {}), inLibrary: comicInLibrary(parts.entries.list(), h) };
    };

    const formBase = () => ({
        settings: parts.settings.get(),
        phone: parts.isPhone(),
        nameTaken: (name: string) => parts.writer.nameTaken(name),
        categories: () => usedCategories(parts.entries.list()),
        authors: () => usedNames(parts.entries.list().map((e) => e.author)),
    });

    const saver = (ctx: AddFormContext) => async (draft: ComicDraft, fetched: ComicSourceData | null): Promise<void> => {
        const id = await parts.writer.create(newComic(draft, now()));
        if (id === null) return;
        new Notice(t("add.added", { name: draft.name }));
        if (fetched) await refresh.adopt(id, fetched).catch((e: unknown) => console.error("[Hoard] could not keep the source data", e));
        const done: AddDone = { kind: "comic", id };
        ctx.done(done);
    };

    const handForm = (host: HTMLElement, ctx: AddFormContext): AddFormHandle =>
        mountComicForm(host, { ...formBase(), purpose: "add", initial: blankDraft(ctx.query), onSubmit: (draft) => saver(ctx)(draft, null) });

    const detailsOf = (p: Picked): Promise<LookupResult<ComicSourceData>> =>
        p.data ? Promise.resolve(found(p.data)) : gateway.details({ malId: p.hit.malId, comicVineId: p.hit.comicVineId, wikidataId: p.hit.wikidataId });

    return {
        kinds: ["comic"],

        async search(_kind, query): Promise<AddSearch> {
            const { hits, skipped } = await gateway.search(query);
            picked.clear();
            const answer: AddSearch = { hits: hits.map((h) => toHit(h)) };
            if (skipped.length > 0) answer.note = t("comics.addSources.skipped", { sources: skipped.map((s) => SOURCE_NAMES[s]).join(", ") });
            return answer;
        },

        renderForm(host, ctx) {
            const p = ctx.hit ? picked.get(ctx.hit.id) : undefined;
            if (!ctx.hit || !p) return handForm(host, ctx);
            const base = { ...formBase(), mapping: parts.settings.get().sourceKindCategories };
            return mountComicHitForm(host, { comic: p.hit, inLibrary: ctx.hit.inLibrary }, detailsOf(p), base, saver(ctx));
        },

        async resolveUrl(text) {
            const link = parseComicLink(text);
            if (!link) return null;
            const result = await gateway.resolveLink(link);
            if (result.status !== "found") return { message: t(LINK_MESSAGES[result.status]) };
            return toHit(result.value, composeComic({ [result.value.source]: result.value }));
        },
    };
}
