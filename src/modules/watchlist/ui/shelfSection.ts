// One section of the card view: a strip, a grouping with one grid per bucket, or the flat grid.

import { CardGrid, type CardGridOptions } from "../../../design-system/CardGrid";
import type { CardModel } from "../../../design-system/PosterCard";
import { renderShelfEmpty, renderShelfHeader, renderShelfStrip, type ShelfHeaderOptions } from "../../../design-system/Shelf";
import { t, type TranslationKey } from "../../../shared/i18n";
import { labelFor } from "../../../shared/i18n/labels";
import type { ShelfSection } from "../../../shared/listing/shelves";
import type { WatchEntry } from "../domain/model";

/** What drawing a section needs; `grids` collects every grid built, so the view can redraw and destroy them. */
export interface SectionContext {
    scroller: HTMLElement;
    models(entries: readonly WatchEntry[]): CardModel[];
    renderCard(model: CardModel): HTMLElement;
    gridOptions: CardGridOptions;
    cardWidth: number;
    grids: CardGrid[];
    /** The header's select box for `entries`, or undefined outside the selection mode. */
    headerSelect(entries: readonly WatchEntry[], label: string): ShelfHeaderOptions["select"];
}

/** The display name of a shelf id. */
export const shelfLabel = (id: string): string => t(`list.shelves.${id}` as TranslationKey);

const BUCKET_LABEL: Record<string, (key: string) => string> = {
    byType: (key) => labelFor("type", key),
    byStatus: (key) => labelFor("status", key),
    byCategory: (key) => key || t("list.noCategory"),
};

function renderGrid(parent: HTMLElement, entries: readonly WatchEntry[], ctx: SectionContext): void {
    const grid = new CardGrid(parent.createDiv({ cls: "hoard-watchlist__grid" }), ctx.gridOptions, ctx.scroller);
    grid.setItems(ctx.models(entries));
    ctx.grids.push(grid);
}

const emptyHint = (parent: HTMLElement, id: string): void => {
    renderShelfEmpty(parent, t(`list.shelfEmpty.${id}` as TranslationKey));
};

/** `Label (N)`, with the select box while selecting. */
function renderHeader(el: HTMLElement, label: string, entries: readonly WatchEntry[], ctx: SectionContext): void {
    renderShelfHeader(el, { label, count: entries.length, select: ctx.headerSelect(entries, label) });
}

function renderStrip(el: HTMLElement, id: string, entries: readonly WatchEntry[], ctx: SectionContext): void {
    renderHeader(el, shelfLabel(id), entries, ctx);
    if (entries.length === 0) emptyHint(el, id);
    else renderShelfStrip(el, ctx.models(entries).map((m) => ctx.renderCard(m)), ctx.cardWidth);
}

function renderBuckets(el: HTMLElement, section: Extract<ShelfSection<WatchEntry>, { kind: "buckets" }>, ctx: SectionContext): void {
    el.createDiv({ cls: "hoard-watchlist__group-title", text: shelfLabel(section.id) });
    if (section.buckets.length === 0) {
        emptyHint(el, section.id);
        return;
    }
    const label = BUCKET_LABEL[section.id] ?? ((key: string) => key);
    for (const bucket of section.buckets) {
        renderHeader(el, label(bucket.key), bucket.entries, ctx);
        renderGrid(el, bucket.entries, ctx);
    }
}

function renderFlat(el: HTMLElement, section: Extract<ShelfSection<WatchEntry>, { kind: "grid" }>, ctx: SectionContext): void {
    if (section.headed) renderHeader(el, shelfLabel(section.id), section.entries, ctx);
    if (section.entries.length === 0) emptyHint(el, section.id);
    else renderGrid(el, section.entries, ctx);
}

export function renderSection(parent: HTMLElement, section: ShelfSection<WatchEntry>, ctx: SectionContext): void {
    const el = parent.createDiv({ cls: "hoard-watchlist__shelf" });
    el.dataset["shelf"] = section.id;
    if (section.kind === "strip") renderStrip(el, section.id, section.entries, ctx);
    else if (section.kind === "buckets") renderBuckets(el, section, ctx);
    else renderFlat(el, section, ctx);
}
