// The sources section of the book detail view: where the data comes from (the Open Library link) and the refresh.

import { createIconButton } from "../../../design-system/IconButton";
import { setBusy } from "../../../design-system/refreshRun";
import { httpsOrEmpty } from "../../../shared/api/httpsUrl";
import { t } from "../../../shared/i18n";
import type { EntryRefreshOutcome } from "../../../shared/services/refreshAll";
import type { BookEntry } from "../domain/model";
import { sourceLinks } from "../domain/sourceLinks";
import { isRefreshingSources, refreshSourcesWithNotice } from "./refreshAction";

/** The drawn section; `refresh` draws it again from the entry shown now. */
export interface SourcesView {
    refresh(): void;
    destroy(): void;
}

/**
 * Draws the sources of the book `current()` shows: the label, the Open Library link (or a line saying it has none)
 * and the refresh button, which asks the source again. Links open outside Obsidian and are https only.
 */
export function renderBookSources(host: HTMLElement, current: () => BookEntry, refresh: (id: string) => Promise<EntryRefreshOutcome>): SourcesView {
    const paint = (): void => {
        host.empty();
        host.createDiv({ cls: "hoard-detail__label", text: t("books.sources.heading") });
        const row = host.createDiv({ cls: "hoard-flex-row" });
        const entry = current();
        const links = sourceLinks(entry).filter((l) => httpsOrEmpty(l.url) !== "");
        if (links.length === 0) {
            row.createSpan({ text: t("books.sources.none"), attr: { "data-field": "no-source" } });
            return;
        }
        for (const link of links) {
            const name = t("books.source.openLibrary");
            row.createEl("a", { text: name, attr: { href: link.url, target: "_blank", rel: "noopener", "aria-label": t("books.sources.open", { name }) } });
        }
        const id = entry.id;
        const button = createIconButton(row, { icon: "refresh-cw", label: t("books.sources.refresh"), variant: "framed" });
        setBusy(button, isRefreshingSources(id));
        button.addEventListener("click", () => {
            setBusy(button, true);
            void refreshSourcesWithNotice(id, () => refresh(id)).then(paint);
        });
    };
    paint();
    return { refresh: paint, destroy: () => host.empty() };
}
