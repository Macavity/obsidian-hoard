// The sources section of the comic detail view: where the data comes from (a link per source id) and the refresh.

import { createIconButton } from "../../../design-system/IconButton";
import { setBusy } from "../../../design-system/refreshRun";
import { httpsOrEmpty } from "../../../shared/api/httpsUrl";
import { t } from "../../../shared/i18n";
import type { ComicEntry } from "../domain/model";
import { comicIdsOf } from "../domain/sourceKey";
import { sourceLinks } from "../domain/sourceLinks";
import type { EntryRefreshOutcome } from "../../../shared/services/refreshAll";
import { isRefreshingSources, refreshSourcesWithNotice } from "./refreshAction";

/** The drawn section; `refresh` draws it again from the entry shown now. */
export interface SourcesView {
    refresh(): void;
    destroy(): void;
}

/**
 * Draws the sources of the comic `current()` shows: the label, a link per source id (or a line saying it has none)
 * and the refresh button, which asks every source of the comic again. Links open outside Obsidian and are https only.
 */
export function renderComicSources(host: HTMLElement, current: () => ComicEntry, refresh: (id: string) => Promise<EntryRefreshOutcome>): SourcesView {
    const paint = (): void => {
        host.empty();
        host.createDiv({ cls: "hoard-detail__label", text: t("comics.sources.heading") });
        const row = host.createDiv({ cls: "hoard-comic-sources" });
        const entry = current();
        const links = sourceLinks(comicIdsOf(entry)).filter((l) => httpsOrEmpty(l.url) !== "");
        if (links.length === 0) {
            row.createSpan({ cls: "hoard-comic-sources__none", text: t("comics.sources.none") });
            return;
        }
        for (const link of links) {
            row.createEl("a", { cls: "hoard-comic-sources__link", text: link.name, attr: { href: link.url, target: "_blank", rel: "noopener", "aria-label": t("comics.sources.open", { name: link.name }) } });
        }
        const id = entry.id;
        const button = createIconButton(row, { icon: "refresh-cw", label: t("comics.sources.refresh"), cls: "hoard-comic-sources__refresh", variant: "framed" });
        setBusy(button, isRefreshingSources(id));
        button.addEventListener("click", () => {
            setBusy(button, true);
            void refreshSourcesWithNotice(id, () => refresh(id)).then(paint);
        });
    };
    paint();
    return { refresh: paint, destroy: () => host.empty() };
}
