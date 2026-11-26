// One section of a list tab's card view: a strip, a grouping with one grid per bucket, or the flat grid.

import type { ShelfSection } from "../shared/listing/shelves";
import { CardGrid, type CardGridOptions } from "./CardGrid";
import type { CardModel } from "./PosterCard";
import { renderShelfEmpty, renderShelfHeader, renderShelfStrip, type ShelfHeaderOptions } from "./Shelf";

/** The section texts, already translated. */
export interface SectionLabels {
    shelf(id: string): string;
    shelfEmpty(id: string): string;
    bucket(shelfId: string, key: string): string;
}

/** What drawing a section needs; `grids` collects every grid built, so the view can redraw and destroy them. */
export interface SectionContext<E> {
    scroller: HTMLElement;
    models(entries: readonly E[]): CardModel[];
    renderCard(model: CardModel): HTMLElement;
    gridOptions: CardGridOptions;
    cardWidth: number;
    grids: CardGrid[];
    labels: SectionLabels;
    /** The header's select box for `entries`, or undefined outside the selection mode. */
    headerSelect(entries: readonly E[], label: string): ShelfHeaderOptions["select"];
}

function renderGrid<E>(parent: HTMLElement, entries: readonly E[], ctx: SectionContext<E>): void {
    const grid = new CardGrid(parent.createDiv({ cls: "hoard-list__grid" }), ctx.gridOptions, ctx.scroller);
    grid.setItems(ctx.models(entries));
    ctx.grids.push(grid);
}

/** `Label (N)`, with the select box while selecting. */
function renderHeader<E>(el: HTMLElement, label: string, entries: readonly E[], ctx: SectionContext<E>): void {
    renderShelfHeader(el, { label, count: entries.length, select: ctx.headerSelect(entries, label) });
}

function renderStrip<E>(el: HTMLElement, id: string, entries: readonly E[], ctx: SectionContext<E>): void {
    renderHeader(el, ctx.labels.shelf(id), entries, ctx);
    if (entries.length === 0) renderShelfEmpty(el, ctx.labels.shelfEmpty(id));
    else renderShelfStrip(el, ctx.models(entries).map((m) => ctx.renderCard(m)), ctx.cardWidth);
}

function renderBuckets<E>(el: HTMLElement, section: Extract<ShelfSection<E>, { kind: "buckets" }>, ctx: SectionContext<E>): void {
    el.createDiv({ cls: "hoard-list__group-title", text: ctx.labels.shelf(section.id) });
    if (section.buckets.length === 0) {
        renderShelfEmpty(el, ctx.labels.shelfEmpty(section.id));
        return;
    }
    for (const bucket of section.buckets) {
        renderHeader(el, ctx.labels.bucket(section.id, bucket.key), bucket.entries, ctx);
        renderGrid(el, bucket.entries, ctx);
    }
}

function renderFlat<E>(el: HTMLElement, section: Extract<ShelfSection<E>, { kind: "grid" }>, ctx: SectionContext<E>): void {
    if (section.headed) renderHeader(el, ctx.labels.shelf(section.id), section.entries, ctx);
    if (section.entries.length === 0) renderShelfEmpty(el, ctx.labels.shelfEmpty(section.id));
    else renderGrid(el, section.entries, ctx);
}

export function renderSection<E>(parent: HTMLElement, section: ShelfSection<E>, ctx: SectionContext<E>): void {
    const el = parent.createDiv({ cls: "hoard-list__shelf" });
    el.dataset["shelf"] = section.id;
    if (section.kind === "strip") renderStrip(el, section.id, section.entries, ctx);
    else if (section.kind === "buckets") renderBuckets(el, section, ctx);
    else renderFlat(el, section, ctx);
}
