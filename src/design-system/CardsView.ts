// CardsView: a list tab's card view: the count line with the rows gear, then every shelf in one scroll container.

import { setIcon } from "obsidian";
import type { ShelfSection } from "../shared/listing/shelves";
import { type CardGrid, type CardGridOptions, cardSizeToMinWidth, computeGridMetrics } from "./CardGrid";
import { type CountLine, renderCountLine } from "./CountLine";
import { createIconButton } from "./IconButton";
import type { ListTabTexts } from "./listTexts";
import { CARD_TEXT_UNDER_HEIGHT, type CardMenuItem, type CardModel, type PosterCardOptions, renderPosterCard } from "./PosterCard";
import { renderSection, type SectionContext } from "./ShelfSection";
import { type SelectionHooks, selectStateOf } from "./selection";

/** How an owner's entries become cards, and what a card does. */
export interface CardsSpec<E> {
    model(e: E, today: string): CardModel;
    /** The ⋮ menu of a card; empty for none. */
    menu(model: CardModel): readonly CardMenuItem[];
    /** A card came into view (only cards in view are built). */
    shown?(model: CardModel): void;
    /** Read on every draw, so a changed setting takes effect. */
    size(phone: boolean): { minCardWidth: number; textStyle: PosterCardOptions["textStyle"] };
    onOpen(id: string): void;
    emptyIcon: string;
    texts: Pick<ListTabTexts, "count" | "rowsCustomize" | "moreActions" | "selectAllIn" | "empty" | "shelf" | "shelfEmpty" | "bucket">;
}

/** The card size settings of a tab. */
export interface CardSizeSettings {
    cardSize: number;
    cardSizePhone: number;
    cardTextStyle: PosterCardOptions["textStyle"];
}

/** The card size the settings ask for on this device: `CardsSpec.size`. */
export function cardSizeOf(s: CardSizeSettings, phone: boolean): ReturnType<CardsSpec<unknown>["size"]> {
    return { minCardWidth: cardSizeToMinWidth(phone ? s.cardSizePhone : s.cardSize), textStyle: s.cardTextStyle };
}

/** `CardsSpec.shown` for a tab that fetches covers: only cards in view are built, and one without a cover asks for it. */
export function askForMissingCover(queue: (id: string) => void): (model: CardModel) => void {
    return (model) => {
        if (!model.coverUrl) queue(model.id);
    };
}

export interface CardsInput<E> {
    sections: readonly ShelfSection<E>[];
    /** Visible titles. */
    count: number;
    today: string;
    selection: SelectionHooks;
}

/** Nothing to show but an empty flat grid (or nothing at all, once search and filters dropped every shelf). */
const isBare = <E>(sections: readonly ShelfSection<E>[]): boolean => {
    const [only] = sections;
    return sections.length === 0 || (sections.length === 1 && only?.kind === "grid" && only.entries.length === 0);
};

function renderEmpty(parent: HTMLElement, icon: string, text: string): void {
    const el = parent.createDiv({ cls: "hoard-list__empty" });
    setIcon(el.createDiv({ cls: "hoard-list__empty-icon" }), icon);
    el.createEl("p", { cls: "hoard-list__empty-text", text });
}

/** Width inside the scroller's padding. */
function contentWidth(el: HTMLElement): number {
    const style = el.win.getComputedStyle(el);
    return Math.max(0, el.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0));
}

const STRIP_OF_SHELF = ".hoard-list__shelf[data-shelf] > .hoard-shelf__strip";

/** How far each strip is scrolled sideways, by its shelf id. */
function stripScrolls(scroller: HTMLElement): Map<string, number> {
    const scrolls = new Map<string, number>();
    for (const strip of Array.from(scroller.querySelectorAll<HTMLElement>(STRIP_OF_SHELF))) {
        const id = strip.parentElement?.dataset["shelf"];
        if (id && strip.scrollLeft > 0) scrolls.set(id, strip.scrollLeft);
    }
    return scrolls;
}

function restoreStripScrolls(scroller: HTMLElement, scrolls: ReadonlyMap<string, number>): void {
    for (const strip of Array.from(scroller.querySelectorAll<HTMLElement>(STRIP_OF_SHELF))) {
        const left = scrolls.get(strip.parentElement?.dataset["shelf"] ?? "");
        if (left !== undefined) strip.scrollLeft = left;
    }
}

/** The tri-state box of a shelf or bucket header while selecting: all of its titles on, or off once all are. */
function headerSelect<E extends { id: string }>(selection: SelectionHooks, allIn: (label: string) => string): SectionContext<E>["headerSelect"] {
    return (entries, label) => {
        if (!selection.selecting) return undefined;
        const ids = entries.map((e) => e.id);
        const state = selectStateOf(selection.selected, ids);
        return { state, label: allIn(label), onToggle: () => selection.onToggleMany(ids, state !== "all") };
    };
}

export class CardsView<E extends { id: string }> {
    private readonly root: HTMLElement;
    private readonly count: CountLine;
    private readonly scroller: HTMLElement;
    private readonly resizeObserver: ResizeObserver;
    private grids: CardGrid[] = [];
    private gridOptions: CardGridOptions | null = null;
    private width = -1;

    /** The right-hand slot of the count line, for controls the tab adds. */
    get countSlot(): HTMLElement {
        return this.count.slot;
    }

    /** `onCustomize`: the gear on the count line. */
    constructor(
        parent: HTMLElement,
        private readonly isPhone: () => boolean,
        private readonly spec: CardsSpec<E>,
        onCustomize: () => void,
    ) {
        this.root = parent.createDiv({ cls: "hoard-list__cards hoard-fill-column" });
        this.count = renderCountLine(this.root, (n) => spec.texts.count(n));
        const gear = createIconButton(this.count.slot, { icon: "settings", label: spec.texts.rowsCustomize, cls: "hoard-list__customize" });
        gear.addEventListener("click", () => onCustomize());
        // the grids window against this one scroller; it carries their host class
        this.scroller = this.root.createDiv({ cls: "hoard-list__shelves hoard-card-grid-host" });
        this.resizeObserver = new ResizeObserver(() => this.applyWidth());
        this.resizeObserver.observe(this.scroller);
    }

    /** Rebuilds every section; the scroll position stays, and so does each strip's. */
    show(input: CardsInput<E>): void {
        this.count.set(input.count);
        const scrollTop = this.scroller.scrollTop;
        const scrolls = stripScrolls(this.scroller);
        this.clear();
        if (isBare(input.sections)) {
            renderEmpty(this.scroller, this.spec.emptyIcon, this.spec.texts.empty);
            return;
        }
        const gridOptions = this.optionsFor(input);
        this.gridOptions = gridOptions;
        this.width = contentWidth(this.scroller);
        const ctx: SectionContext<E> = {
            scroller: this.scroller,
            models: (entries) => entries.map((e) => this.modelOf(e, input)),
            renderCard: (model) => gridOptions.render(model),
            gridOptions,
            cardWidth: this.stripWidth(),
            grids: this.grids,
            labels: this.spec.texts,
            headerSelect: headerSelect<E>(input.selection, (label) => this.spec.texts.selectAllIn(label)),
        };
        for (const section of input.sections) renderSection(this.scroller, section, ctx);
        // the width was read from the emptied scroller: the drawn shelves can bring up a scrollbar, which no resize reports
        // when it was there before the redraw too
        this.applyWidth();
        // emptying the scroller dropped its position to 0, and each grid windowed against that while being built
        this.scroller.scrollTop = scrollTop;
        for (const grid of this.grids) grid.syncToScroll();
        restoreStripScrolls(this.scroller, scrolls);
    }

    destroy(): void {
        this.resizeObserver.disconnect();
        this.clear();
        this.root.remove();
    }

    private clear(): void {
        for (const grid of this.grids.splice(0)) grid.destroy();
        this.scroller.empty();
    }

    private modelOf(e: E, input: CardsInput<E>): CardModel {
        const model = this.spec.model(e, input.today);
        if (input.selection.selecting) model.selected = input.selection.selected.has(e.id);
        return model;
    }

    /** Strip cards are as wide as the cards of a grid at the scroller's width. */
    private stripWidth(): number {
        const opts = this.gridOptions;
        return opts ? computeGridMetrics(this.width, opts.minCardWidth, 0).cardWidth : 0;
    }

    /** A new width changes the strip cards' height: every grid below one measures its place again. */
    private applyWidth(): void {
        const width = contentWidth(this.scroller);
        if (width === this.width || !this.gridOptions) return;
        this.width = width;
        const cardWidth = `${this.stripWidth()}px`;
        for (const strip of Array.from(this.scroller.querySelectorAll<HTMLElement>(".hoard-shelf__strip"))) strip.setCssProps({ "--hoard-shelf-card-width": cardWidth });
        for (const grid of this.grids) grid.setOptions(this.gridOptions);
    }

    private optionsFor(input: CardsInput<E>): CardGridOptions {
        const { selection } = input;
        const { spec } = this;
        const { minCardWidth, textStyle } = spec.size(this.isPhone());
        const card: PosterCardOptions = {
            textStyle,
            menuLabel: spec.texts.moreActions,
            onOpen: (id) => {
                if (selection.selecting) selection.onToggle(id);
                else spec.onOpen(id);
            },
            menu: [],
            menuFor: (model) => spec.menu(model),
        };
        return {
            minCardWidth,
            textHeight: textStyle === "under" ? CARD_TEXT_UNDER_HEIGHT : 0,
            render: (model) => {
                spec.shown?.(model);
                return renderPosterCard(model, card);
            },
        };
    }
}
