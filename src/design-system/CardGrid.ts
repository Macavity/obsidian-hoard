// CardGrid: a flat poster grid that keeps only the visible rows (plus overscan) in the document.
// It hangs in a mount and windows against a scroller (by default the mount itself, which then gets
// the host class). Several grids and other content may share one scroller: each one computes its
// window from its own place in the scrolled content. The grid element reserves the full height, its
// padding-top moves the materialised rows to their place. The window maths lives in GridWindow.ts.

import { computeGridWindow, planWindowChange, type GridWindow, type WindowChange } from "./GridWindow";
import type { CardModel } from "./PosterCard";

const GRID_GAP = 12;
const OVERSCAN_ROWS = 2;
const DEFAULT_STEP_INDEX = 3;

/** Minimum card width per "card size" step; index = step + 3 (steps −3..+3), step 0 = 160px. */
export const CARD_SIZE_WIDTHS: readonly number[] = [100, 120, 140, 160, 185, 215, 250];

/** Minimum card width of a stored card size step: rounded, clamped to −3..+3, a missing step reads as 0. */
export function cardSizeToMinWidth(step: number | undefined): number {
    const index = Math.round(step ?? 0) + DEFAULT_STEP_INDEX;
    const clamped = Math.max(0, Math.min(CARD_SIZE_WIDTHS.length - 1, Number.isNaN(index) ? DEFAULT_STEP_INDEX : index));
    return CARD_SIZE_WIDTHS[clamped] ?? 160;
}

export interface GridMetrics {
    cols: number;
    cardWidth: number;
    /** Poster (2:3) plus the text block under it. */
    cellHeight: number;
    /** Cell plus the gap below it. */
    rowHeight: number;
}

/** Columns and cell size for a grid `width` px wide; columns share the width equally. */
export function computeGridMetrics(width: number, minCardWidth: number, textHeight: number): GridMetrics {
    const cols = Math.max(1, Math.floor((width + GRID_GAP) / (minCardWidth + GRID_GAP)));
    const cardWidth = Math.max(0, (width - GRID_GAP * (cols - 1)) / cols);
    const cellHeight = cardWidth * 1.5 + textHeight;
    return { cols, cardWidth, cellHeight, rowHeight: cellHeight + GRID_GAP };
}

export interface CardGridOptions {
    minCardWidth: number;
    /** Height of a text block under the poster (`CARD_TEXT_UNDER_HEIGHT`); 0 or omitted for none. */
    textHeight?: number;
    render(model: CardModel): HTMLElement;
}

/**
 * Top of `el`'s border box in `scroller`'s scrolled content, from the offset chain (offsetTop ignores
 * scrolling). Fast path: the scroller is positioned, so the chain ends at it. Otherwise both chains
 * run to the same root and the scroller's own top and border are subtracted.
 */
function offsetInScroller(el: HTMLElement, scroller: HTMLElement): number {
    let top = 0;
    let node: Element | null = el;
    while (node?.instanceOf(HTMLElement) && node !== scroller) {
        top += node.offsetTop;
        node = node.offsetParent;
    }
    if (node === scroller) return top;
    let scrollerTop = scroller.clientTop;
    for (let n: Element | null = scroller; n?.instanceOf(HTMLElement); n = n.offsetParent) scrollerTop += n.offsetTop;
    return top - scrollerTop;
}

export class CardGrid {
    private readonly grid: HTMLElement;
    private readonly scroller: HTMLElement;
    /** The grid owns the scroller (it is the mount) and so sets its host class. */
    private readonly ownsScroller: boolean;
    private readonly resizeObserver: ResizeObserver;
    private readonly onScroll = (): void => this.update();
    private items: readonly CardModel[] = [];
    private width = 0;
    private layoutKey = "";
    /** Materialised item window (inclusive); (-1, -1) = nothing rendered yet. */
    private first = -1;
    private last = -1;

    /**
     * `mount` holds the grid and gives its width; `scroller` scrolls (default: `mount`). A separate
     * scroller is styled by the caller and must contain `mount`.
     */
    constructor(
        private readonly mount: HTMLElement,
        private opts: CardGridOptions,
        scroller?: HTMLElement,
    ) {
        this.scroller = scroller ?? mount;
        this.ownsScroller = this.scroller === mount;
        if (this.ownsScroller) mount.addClass("hoard-card-grid-host");
        this.grid = mount.createDiv({ cls: "hoard-card-grid" });
        this.scroller.addEventListener("scroll", this.onScroll, { passive: true });
        this.resizeObserver = new ResizeObserver(() => this.redraw());
        this.resizeObserver.observe(mount);
        if (!this.ownsScroller) this.resizeObserver.observe(this.scroller);
    }

    /** Shows `items`, rebuilding the visible cards; the scroll position stays. */
    setItems(items: readonly CardModel[]): void {
        this.items = items;
        this.redraw();
    }

    /** Applies new sizes or a new render callback in place; the scroll position stays. */
    setOptions(opts: CardGridOptions): void {
        this.opts = opts;
        this.redraw();
    }

    /** Takes up a scroll position set in code, before its scroll event arrives (a hidden window may never fire it). */
    syncToScroll(): void {
        this.update();
    }

    destroy(): void {
        this.scroller.removeEventListener("scroll", this.onScroll);
        this.resizeObserver.disconnect();
        this.grid.remove();
        if (this.ownsScroller) this.mount.removeClass("hoard-card-grid-host");
    }

    private redraw(): void {
        const scrollTop = this.scroller.scrollTop;
        this.width = this.contentWidth();
        this.first = -1;
        this.last = -1;
        this.update();
        this.scroller.scrollTop = scrollTop;
    }

    private contentWidth(): number {
        const style = this.mount.win.getComputedStyle(this.mount);
        const padding = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
        return Math.max(0, this.mount.clientWidth - padding);
    }

    private update(): void {
        const metrics = computeGridMetrics(this.width, this.opts.minCardWidth, this.opts.textHeight ?? 0);
        // a grid entirely above or below the viewport (± overscan) gets an empty window and renders nothing
        const localScrollTop = this.scroller.scrollTop - offsetInScroller(this.grid, this.scroller);
        const win = computeGridWindow(localScrollTop, this.scroller.clientHeight, metrics, this.items.length, OVERSCAN_ROWS);
        this.applyLayout(win, metrics);
        const change = planWindowChange({ first: this.first, last: this.last }, { first: win.firstIndex, last: win.lastIndex });
        if (change.kind === "none") return;
        this.first = win.firstIndex;
        this.last = win.lastIndex;
        this.applyChange(change, win);
    }

    private applyLayout(win: GridWindow, metrics: GridMetrics): void {
        // a same-window scroll tick writes nothing, so it does not dirty layout
        const key = `${win.totalRows}|${win.firstRow}|${metrics.cols}|${metrics.cellHeight}`;
        if (key === this.layoutKey) return;
        this.layoutKey = key;
        // padding-top, not a transform: a transform makes Chromium report the stationary cards as layout shift
        this.grid.setCssProps({
            "--hoard-card-grid-height": `${win.totalRows * metrics.rowHeight}px`,
            "--hoard-card-grid-offset": `${win.firstRow * metrics.rowHeight}px`,
            "--hoard-card-grid-columns": String(metrics.cols),
            "--hoard-card-grid-row-height": `${metrics.cellHeight}px`,
        });
    }

    private applyChange(change: Exclude<WindowChange, { kind: "none" }>, win: GridWindow): void {
        if (change.kind === "replace") {
            this.grid.empty();
            this.insert([win.firstIndex, win.lastIndex], null);
            return;
        }
        for (let i = 0; i < change.trimStart; i++) this.grid.firstElementChild?.remove();
        for (let i = 0; i < change.trimEnd; i++) this.grid.lastElementChild?.remove();
        if (change.prepend) this.insert(change.prepend, this.grid.firstChild);
        if (change.append) this.insert(change.append, null);
    }

    /** Renders items `from..to` (inclusive) in order before `before`, or at the end for null. */
    private insert([from, to]: [number, number], before: Node | null): void {
        for (const model of this.items.slice(from, to + 1)) this.grid.insertBefore(this.opts.render(model), before);
    }
}
