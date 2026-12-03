// The form side of the watchlist in the add dialog: step 2 for a found hit (details once, from what the payload
// carries or from the sources) and the blank form for an entry by hand; saves the entry as a note and hands the
// sources' data to the cache.

import { found, type LookupResult } from "../../../shared/api/lookup";
import type { MediaDetails, MediaKind } from "../../../shared/api/mediaTypes";
import { saveFetched } from "../../../design-system/FetchedForm";
import { usedCategories } from "../../../shared/listing/category";
import type { ReadonlySettings, SettingsRead } from "../../settings/exports";
import type { AddCreator, AddDone, AddFormContext, AddKind } from "../../add/exports";
import { newEntry } from "../domain/newEntry";
import type { SourceGateway } from "../services/SourceGateway";
import type { SourceRefreshService } from "../services/SourceRefreshService";
import type { WatchlistRead } from "../services/WatchlistReader";
import type { WatchlistWrite } from "../services/WatchlistWriter";
import type { AddFormSettings } from "./AddForm";
import { type HitFormSave, mountHitForm } from "./AddHitForm";
import type { MediaPayload } from "./watchlistAddFinder";

/** The settings adding an entry reads: those of the form and the rules for an entry added as Completed. */
export type AddSettings = AddFormSettings & Pick<ReadonlySettings, "autoCompleteOnLastEpisode" | "setFinishDateAutomatically">;

const KINDS: readonly MediaKind[] = ["anime", "series", "movie"];

/** The dialog hands this creator only its own kinds; the guard keeps a stray one from mounting a form. */
const isMediaKind = (kind: AddKind): kind is MediaKind => KINDS.some((k) => k === kind);

export interface WatchlistCreatorParts {
    gateway: Pick<SourceGateway, "details">;
    entries: Pick<WatchlistRead, "list">;
    writer: Pick<WatchlistWrite, "create" | "nameTaken">;
    refresh: Pick<SourceRefreshService, "adopt">;
    settings: Pick<SettingsRead<AddSettings>, "get">;
    isPhone: () => boolean;
    now?: () => Date;
}

/** The creator of the watchlist. A payload that carries details makes no request; otherwise they come once, by the hit's ids. */
export function createWatchlistAddCreator(parts: WatchlistCreatorParts): AddCreator<MediaPayload> {
    const { gateway, entries, writer, refresh, settings, isPhone, now = () => new Date() } = parts;

    const base = () => ({ settings: settings.get(), phone: isPhone(), nameTaken: (name: string) => writer.nameTaken(name), categories: () => usedCategories(entries.list()) });

    const saver = (kind: MediaKind, done: (result: AddDone) => void): HitFormSave => {
        return (draft, fetched) =>
            saveFetched(
                () => writer.create(newEntry(draft, settings.get(), now())),
                draft.name,
                fetched,
                (id, details) => refresh.adopt(id, details),
                (id) => done({ kind, id }),
            );
    };

    const detailsFor = ({ hit, details }: MediaPayload): Promise<LookupResult<MediaDetails>> =>
        details ? Promise.resolve(found(details)) : gateway.details(hit.kind, { imdbId: hit.imdbId, tmdbId: hit.tmdbId, malId: hit.malId });

    return {
        hitForm(host, hit, ctx) {
            const kind = hit.payload.hit.kind;
            return mountHitForm(host, { kind, hit: hit.payload.hit, inLibrary: hit.inLibrary, query: ctx.query }, detailsFor(hit.payload), base(), saver(kind, (result) => ctx.done(result)));
        },

        handForm(host, ctx: AddFormContext) {
            const kind = ctx.kind;
            if (!isMediaKind(kind)) return { destroy: () => host.empty() };
            return mountHitForm(host, { kind, hit: null, inLibrary: false, query: ctx.query }, null, base(), saver(kind, (result) => ctx.done(result)));
        },
    };
}
