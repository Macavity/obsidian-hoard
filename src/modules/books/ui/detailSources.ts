// The sources section of the book detail view: the Open Library link and the refresh, which asks it again.

import { renderDetailSources, type SourcesView } from "../../../design-system/DetailSources";
import { t } from "../../../shared/i18n";
import type { EntryRefreshOutcome } from "../../../shared/services/refreshAll";
import type { BookEntry } from "../domain/model";
import { sourceLinks } from "../domain/sourceLinks";
import { sourcesRefresh } from "./refreshAction";

/** Draws the sources of the book `current()` shows; see `renderDetailSources`. */
export function renderBookSources(host: HTMLElement, current: () => BookEntry, refresh: (id: string) => Promise<EntryRefreshOutcome>): SourcesView {
    return renderDetailSources(host, {
        current,
        links: (entry) => sourceLinks(entry).map((link) => ({ name: t("books.source.openLibrary"), url: link.url })),
        texts: { heading: t("books.sources.heading"), none: t("books.sources.none"), refresh: t("books.sources.refresh"), open: (name) => t("books.sources.open", { name }) },
        refresh,
        notice: sourcesRefresh,
    });
}
