// The form side of the comics' add dialog: step 2 for a picked hit, or a comic by hand, saved as a note in Comics/;
// the sources' answer goes to the cache.

import { found, type LookupResult } from "../../../shared/api/lookup";
import { readingAdd } from "../../../design-system/ReadingForm";
import type { AddCreator, AddFormContext, AddFormHandle, AddHit } from "../../add/exports";
import type { ReadonlySettings, SettingsRead } from "../../settings/exports";
import { blankDraft, type ComicDraft, newComic } from "../domain/newComic";
import type { ComicSourceData } from "../domain/sourceData";
import type { ComicGateway } from "../services/ComicGateway";
import type { ComicRefreshService } from "../services/ComicRefreshService";
import type { ComicsRead } from "../services/comicsReader";
import type { ComicsWrite } from "../services/comicsWriter";
import { type ComicFormSettings, mountComicForm } from "./ComicForm";
import { mountComicHitForm } from "./ComicHitForm";
import type { ComicPayload } from "./comicsAddFinder";

/** The settings adding a comic reads: those of the form, and the category per source kind. */
export type ComicAddSettings = ComicFormSettings & Pick<ReadonlySettings, "sourceKindCategories">;

/** The sources behind the search, the links and step 2. */
export interface ComicAddSources {
    gateway: Pick<ComicGateway, "search" | "details" | "resolveLink">;
    refresh: Pick<ComicRefreshService, "adopt">;
}

export interface ComicsCreatorParts {
    entries: Pick<ComicsRead, "list">;
    writer: Pick<ComicsWrite, "create" | "nameTaken">;
    settings: Pick<SettingsRead<ComicAddSettings>, "get">;
    gateway: Pick<ComicGateway, "details">;
    refresh: Pick<ComicRefreshService, "adopt">;
    isPhone: () => boolean;
    now?: () => Date;
}

/** The add creator of the comics. */
export function createComicsAddCreator(parts: ComicsCreatorParts): AddCreator<ComicPayload> {
    const { formStart, saver } = readingAdd<"comic", Parameters<typeof parts.writer.create>[0], ComicDraft, ComicSourceData>(parts, "comic", newComic);

    const detailsOf = (p: ComicPayload): Promise<LookupResult<ComicSourceData>> =>
        p.data ? Promise.resolve(found(p.data)) : parts.gateway.details({ malId: p.hit.malId, comicVineId: p.hit.comicVineId, wikidataId: p.hit.wikidataId });

    return {
        hitForm(host: HTMLElement, hit: AddHit<ComicPayload>, ctx: AddFormContext): AddFormHandle {
            const base = { ...formStart(), mapping: parts.settings.get().sourceKindCategories };
            return mountComicHitForm(host, { comic: hit.payload.hit, inLibrary: hit.inLibrary }, detailsOf(hit.payload), base, saver(ctx));
        },

        handForm(host: HTMLElement, ctx: AddFormContext): AddFormHandle {
            return mountComicForm(host, { ...formStart(), purpose: "add", initial: blankDraft(ctx.query), onSubmit: (draft) => saver(ctx)(draft, null) });
        },
    };
}
