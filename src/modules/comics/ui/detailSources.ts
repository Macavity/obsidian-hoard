// The sources section of the comic detail view: a link per source id and the refresh, which asks every source again.

import { renderDetailSources, type SourcesView } from "../../../design-system/DetailSources";
import { t } from "../../../shared/i18n";
import type { EntryRefreshOutcome } from "../../../shared/services/refreshAll";
import type { ComicEntry } from "../domain/model";
import { comicIdsOf } from "../domain/sourceKey";
import { sourceLinks } from "../domain/sourceLinks";
import { sourcesRefresh } from "./refreshAction";

/** Draws the sources of the comic `current()` shows; see `renderDetailSources`. */
export function renderComicSources(host: HTMLElement, current: () => ComicEntry, refresh: (id: string) => Promise<EntryRefreshOutcome>): SourcesView {
    return renderDetailSources(host, {
        current,
        links: (entry) => sourceLinks(comicIdsOf(entry)),
        texts: { heading: t("comics.sources.heading"), none: t("comics.sources.none"), refresh: t("comics.sources.refresh"), open: (name) => t("comics.sources.open", { name }) },
        refresh,
        notice: sourcesRefresh,
    });
}
