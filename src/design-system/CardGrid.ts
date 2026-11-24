// CardGrid: a flat poster grid that keeps only the visible rows (plus overscan) in the document.
// It scrolls at its host: the grid element reserves the full height, its padding-top moves the
// materialised rows to their place. The window maths lives in gridWindow.ts.

import { computeGridWindow, planWindowChange, type GridWindow, type WindowChange } from "./gridWindow";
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

export class CardGrid {
    private readonly grid: HTMLElement;
    private readonly resizeObserver: ResizeObserver;
    private readonly onScroll = (): void => this.update();
    private items: readonly CardModel[] = [];
    private width = 0;
    private layoutKey = "";
    /** Materialised item window (inclusive); (-1, -1) = nothing rendered yet. */
    private first = -1;
    private last = -1;

    constructor(
        private readonly host: HTMLElement,
        private opts: CardGridOptions,
    ) {
        host.addClass("hoard-card-grid-host");
        this.grid = host.createDiv({ cls: "hoard-card-grid" });
        host.addEventListener("scroll", this.onScroll, { passive: true });
        this.resizeObserver = new ResizeObserver(() => this.redraw());
        this.resizeObserver.observe(host);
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

    destroy(): void {
        this.host.removeEventListener("scroll", this.onScroll);
        this.resizeObserver.disconnect();
        this.grid.remove();
        this.host.removeClass("hoard-card-grid-host");
    }

    private redraw(): void {
        const scrollTop = this.host.scrollTop;
        this.width = this.contentWidth();
        this.first = -1;
        this.last = -1;
        this.update();
        this.host.scrollTop = scrollTop;
    }

    private contentWidth(): number {
        const style = this.host.win.getComputedStyle(this.host);
        const padding = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
        return Math.max(0, this.host.clientWidth - padding);
    }

    private update(): void {
        const metrics = computeGridMetrics(this.width, this.opts.minCardWidth, this.opts.textHeight ?? 0);
        // the host is the grid's offset parent (src/styles/grid.css), so offsetTop is its place in the scrolled content
        const localScrollTop = this.host.scrollTop - this.grid.offsetTop;
        const win = computeGridWindow(localScrollTop, this.host.clientHeight, metrics, this.items.length, OVERSCAN_ROWS);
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
