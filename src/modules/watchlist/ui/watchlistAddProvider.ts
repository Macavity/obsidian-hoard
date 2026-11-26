// The watchlist's side of the add dialog: searches the sources per kind, resolves pasted links and saves the
// picked title as a note, handing the sources' data to the cache.

import { Notice } from "obsidian";
import { found, type LookupResult } from "../../../shared/api/lookup";
import type { MediaDetails, MediaHit, MediaKind } from "../../../shared/api/mediaTypes";
import { t, type TranslationKey } from "../../../shared/i18n";
import { apiLabel } from "../../../shared/i18n/apiErrorText";
import type { ReadonlySettings, SettingsRead } from "../../settings/exports";
import type { AddDone, AddHit, AddKind, AddProvider, AddSearch } from "../../add/exports";
import { usedCategories } from "../../../shared/listing/category";
import { hitIdOf, idsOfHitId } from "../domain/hitId";
import { isInLibrary } from "../domain/library";
import { newEntry } from "../domain/newEntry";
import { parseTitleLink } from "../domain/titleLink";
import type { SourceGateway } from "../services/SourceGateway";
import type { SourceRefreshService } from "../services/SourceRefreshService";
import type { WatchlistRead } from "../services/WatchlistReader";
import type { WatchlistWrite } from "../services/WatchlistWriter";
import type { AddFormSettings } from "./AddForm";
import { type HitFormSave, mountHitForm } from "./AddHitForm";

/** The settings adding an entry reads: those of the form and the rules for an entry added as Completed. */
export type AddSettings = AddFormSettings & Pick<ReadonlySettings, "autoCompleteOnLastEpisode" | "setFinishDateAutomatically">;

const KINDS: readonly MediaKind[] = ["anime", "series", "movie"];

/** The dialog hands this provider only its own kinds; the guard keeps a stray one from reaching the sources. */
const isMediaKind = (kind: AddKind): kind is MediaKind => KINDS.some((k) => k === kind);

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

/**
 * The add provider of the watchlist. A hit carries its source ids in its id, so the form asks for its details
 * without a lookup table; a resolved link keeps its details for the form, which then makes no second request.
 */
export function createWatchlistAddProvider(
    gateway: Pick<SourceGateway, "search" | "details" | "resolveLink">,
    entries: Pick<WatchlistRead, "list">,
    writer: Pick<WatchlistWrite, "create" | "nameTaken">,
    refresh: Pick<SourceRefreshService, "adopt">,
    settings: Pick<SettingsRead<AddSettings>, "get">,
    isPhone: () => boolean,
    now: () => Date = () => new Date(),
): AddProvider {
    let resolved: { id: string; details: MediaDetails } | null = null;

    const toHit = (hit: MediaHit): AddHit => ({
        kind: hit.kind,
        id: hitIdOf(hit),
        title: hit.title,
        meta: metaOf(hit),
        ...(hit.posterUrl ? { thumbUrl: hit.posterUrl } : {}),
        inLibrary: isInLibrary(entries.list(), hit),
    });

    const detailsFor = (kind: MediaKind, hit: AddHit): Promise<LookupResult<MediaDetails>> => {
        if (resolved?.id === hit.id) return Promise.resolve(found(resolved.details));
        return gateway.details(kind, idsOfHitId(hit.id));
    };

    const saver = (kind: MediaKind, done: (result: AddDone) => void): HitFormSave => {
        return async (draft, fetched) => {
            const id = await writer.create(newEntry(draft, settings.get(), now()));
            if (id === null) return;
            new Notice(t("add.added", { name: draft.name }));
            if (fetched) await refresh.adopt(id, fetched).catch((e: unknown) => console.error("[Hoard] could not keep the source data", e));
            done({ kind, id });
        };
    };

    return {
        kinds: KINDS,

        async search(kind, query): Promise<AddSearch> {
            if (!isMediaKind(kind)) return { hits: [] };
            const { hits, skipped } = await gateway.search(kind, query);
            const answer: AddSearch = { hits: hits.map(toHit) };
            if (skipped.length > 0) answer.note = t("add.skipped", { sources: skipped.map(apiLabel).join(", ") });
            return answer;
        },

        renderForm(host, ctx) {
            const kind = ctx.kind;
            if (!isMediaKind(kind)) return { destroy: () => host.empty() };
            const base = { settings: settings.get(), phone: isPhone(), nameTaken: (name: string) => writer.nameTaken(name), categories: () => usedCategories(entries.list()) };
            const details = ctx.hit ? detailsFor(kind, ctx.hit) : null;
            return mountHitForm(host, { ...ctx, kind }, details, base, saver(kind, (result) => ctx.done(result)));
        },

        async resolveUrl(text) {
            const link = parseTitleLink(text);
            if (!link) return null;
            const result = await gateway.resolveLink(link);
            if (result.status !== "found") return { message: t(LINK_MESSAGES[result.status]) };
            const hit = toHit(result.value);
            resolved = { id: hit.id, details: result.value };
            return hit;
        },
    };
}
