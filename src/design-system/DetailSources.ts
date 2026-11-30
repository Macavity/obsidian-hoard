// The sources section of a detail view: where the entry's data comes from (a link per source) and its refresh
// button. Knows no Type: the owner hands in the links of the entry, the texts and the refresh with its notices.

import { httpsOrEmpty } from "../shared/api/httpsUrl";
import { createIconButton } from "./IconButton";
import { type NoticedRefresh, setBusy } from "./refreshRun";

export interface DetailSourceLink {
    name: string;
    url: string;
}

export interface DetailSourcesTexts {
    heading: string;
    /** The line shown while the entry has no source. */
    none: string;
    refresh: string;
    /** The accessible label of the link to source `name`. */
    open(name: string): string;
}

export interface DetailSourcesOptions<E extends { id: string }, O> {
    /** The entry shown now; read on every repaint. */
    current: () => E;
    links: (e: E) => readonly DetailSourceLink[];
    texts: DetailSourcesTexts;
    /** The refresh of the entry, run through `notice`, which keeps the button busy over a repaint. */
    refresh: (id: string) => Promise<O>;
    notice: NoticedRefresh<O>;
}

/** The drawn section; `refresh` draws it again from the entry shown now. */
export interface SourcesView {
    refresh(): void;
    destroy(): void;
}

/**
 * Draws the label, a link per source (or a line saying there is none) and the refresh button, which asks the sources
 * again and then draws the entry as it is. Links open outside Obsidian and are https only.
 */
export function renderDetailSources<E extends { id: string }, O>(host: HTMLElement, opts: DetailSourcesOptions<E, O>): SourcesView {
    const { texts, notice } = opts;
    const paint = (): void => {
        host.empty();
        host.createDiv({ cls: "hoard-detail__label", text: texts.heading });
        const row = host.createDiv({ cls: "hoard-detail-sources" });
        const entry = opts.current();
        const links = opts.links(entry).filter((l) => httpsOrEmpty(l.url) !== "");
        if (links.length === 0) {
            row.createSpan({ cls: "hoard-detail-sources__none", text: texts.none });
            return;
        }
        for (const link of links) {
            row.createEl("a", { cls: "hoard-detail-sources__link", text: link.name, attr: { href: link.url, target: "_blank", rel: "noopener", "aria-label": texts.open(link.name) } });
        }
        const id = entry.id;
        const button = createIconButton(row, { icon: "refresh-cw", label: texts.refresh, cls: "hoard-detail-sources__refresh", variant: "framed" });
        setBusy(button, notice.isRunning(id));
        button.addEventListener("click", () => {
            setBusy(button, true);
            void notice.run(id, () => opts.refresh(id)).then(paint);
        });
    };
    paint();
    return { refresh: paint, destroy: () => host.empty() };
}
