// The card view: the count line with the rows gear, then every shelf in one scroll container.

import { setIcon } from "obsidian";
import { type CardGrid, type CardGridOptions, cardSizeToMinWidth, computeGridMetrics } from "../../../design-system/CardGrid";
import { createIconButton } from "../../../design-system/IconButton";
import { CARD_TEXT_UNDER_HEIGHT, type CardModel, type PosterCardOptions, renderPosterCard } from "../../../design-system/PosterCard";
import { t } from "../../../shared/i18n";
import type { WatchEntry } from "../domain/model";
import type { ShelfSection } from "../../../shared/listing/shelves";
import { toCardModel } from "./cardModel";
import { type CountLine, renderCountLine } from "./countLine";
import { refreshWithNotice } from "./refreshAction";
import { renderSection, type SectionContext } from "./shelfSection";
import { selectStateOf } from "./selection";
import type { CardSources, SelectionHooks, TabSettings, WatchlistOpeners } from "./tabTypes";

export interface CardsInput {
    sections: readonly ShelfSection<WatchEntry>[];
    /** Visible titles. */
    count: number;
    settings: TabSettings;
    today: string;
    selection: SelectionHooks;
}

/** Nothing to show but an empty flat grid (or nothing at all, once search and filters dropped every shelf). */
const isBare = (sections: readonly ShelfSection<WatchEntry>[]): boolean => {
    const [only] = sections;
    return sections.length === 0 || (sections.length === 1 && only?.kind === "grid" && only.entries.length === 0);
};

function renderEmpty(parent: HTMLElement): void {
    const el = parent.createDiv({ cls: "hoard-watchlist__empty" });
    setIcon(el.createDiv({ cls: "hoard-watchlist__empty-icon" }), "film");
    el.createEl("p", { cls: "hoard-watchlist__empty-text", text: t("list.empty") });
}

/** Width inside the scroller's padding. */
function contentWidth(el: HTMLElement): number {
    const style = el.win.getComputedStyle(el);
    return Math.max(0, el.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0));
}

const STRIP_OF_SHELF = ".hoard-watchlist__shelf[data-shelf] > .hoard-shelf__strip";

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
function headerSelect(selection: SelectionHooks): SectionContext["headerSelect"] {
    return (entries, label) => {
        if (!selection.selecting) return undefined;
        const ids = entries.map((e) => e.id);
        const state = selectStateOf(selection.selected, ids);
        return { state, label: t("list.select.allIn", { label }), onToggle: () => selection.onToggleMany(ids, state !== "all") };
    };
}

export class CardsView {
    private readonly root: HTMLElement;
    private readonly count: CountLine;
    private readonly scroller: HTMLElement;
    private readonly resizeObserver: ResizeObserver;
    private grids: CardGrid[] = [];
    private gridOptions: CardGridOptions | null = null;
    private width = -1;

    /** `onCustomize`: the gear on the count line. */
    constructor(
        parent: HTMLElement,
        private readonly isPhone: () => boolean,
        private readonly openers: Pick<WatchlistOpeners, "openDetail" | "openEdit" | "toggleFavorite">,
        private readonly sources: CardSources,
        onCustomize: () => void,
    ) {
        this.root = parent.createDiv({ cls: "hoard-watchlist__cards hoard-fill-column" });
        this.count = renderCountLine(this.root);
        const gear = createIconButton(this.count.el, { icon: "settings", label: t("list.rows.customize"), cls: "hoard-watchlist__customize" });
        gear.addEventListener("click", () => onCustomize());
        // the grids window against this one scroller; it carries their host class
        this.scroller = this.root.createDiv({ cls: "hoard-watchlist__shelves hoard-card-grid-host" });
        this.resizeObserver = new ResizeObserver(() => this.onResize());
        this.resizeObserver.observe(this.scroller);
    }

    /** Rebuilds every section; the scroll position stays, and so does each strip's. */
    show(input: CardsInput): void {
        this.count.set(input.count);
        const scrollTop = this.scroller.scrollTop;
        const scrolls = stripScrolls(this.scroller);
        this.clear();
        if (isBare(input.sections)) {
            renderEmpty(this.scroller);
            return;
        }
        const gridOptions = this.optionsFor(input);
        this.gridOptions = gridOptions;
        this.width = contentWidth(this.scroller);
        const ctx = {
            scroller: this.scroller,
            models: (entries: readonly WatchEntry[]) => entries.map((e) => this.modelOf(e, input)),
            renderCard: (model: CardModel) => gridOptions.render(model),
            gridOptions,
            cardWidth: this.stripWidth(),
            grids: this.grids,
            headerSelect: headerSelect(input.selection),
        };
        for (const section of input.sections) renderSection(this.scroller, section, ctx);
        this.scroller.scrollTop = scrollTop;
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

    private modelOf(e: WatchEntry, input: CardsInput): CardModel {
        const model = toCardModel(e, input.settings, input.today);
        if (input.selection.selecting) model.selected = input.selection.selected.has(e.id);
        return model;
    }

    /** Strip cards are as wide as the cards of a grid at the scroller's width. */
    private stripWidth(): number {
        const opts = this.gridOptions;
        return opts ? computeGridMetrics(this.width, opts.minCardWidth, 0).cardWidth : 0;
    }

    /** A new width changes the strip cards' height: every grid below one measures its place again. */
    private onResize(): void {
        const width = contentWidth(this.scroller);
        if (width === this.width || !this.gridOptions) return;
        this.width = width;
        const cardWidth = `${this.stripWidth()}px`;
        for (const strip of Array.from(this.scroller.querySelectorAll<HTMLElement>(".hoard-shelf__strip"))) strip.setCssProps({ "--hoard-shelf-card-width": cardWidth });
        for (const grid of this.grids) grid.setOptions(this.gridOptions);
    }

    private optionsFor(input: CardsInput): CardGridOptions {
        const { settings, selection } = input;
        const textStyle = settings.cardTextStyle;
        const { openers, sources } = this;
        const refresh = (what: "poster" | "rating") => (id: string): void => {
            void refreshWithNotice(id, what, () => sources.refresh(id, what));
        };
        const card: PosterCardOptions = {
            textStyle,
            menuLabel: t("list.card.moreActions"),
            onOpen: (id) => {
                if (selection.selecting) selection.onToggle(id);
                else openers.openDetail(id);
            },
            menu: [],
            // the corner heart marks a favourite, so the card model says which toggle to offer
            menuFor: (model) => [
                { label: t("list.card.edit"), run: (id: string) => openers.openEdit(id) },
                { label: t(model.corner ? "list.card.removeFavorite" : "list.card.addFavorite"), run: (id: string) => openers.toggleFavorite(id) },
                { label: t("list.card.refreshPoster"), run: refresh("poster") },
                { label: t("list.card.refreshRating"), run: refresh("rating") },
            ],
        };
        return {
            minCardWidth: cardSizeToMinWidth(this.isPhone() ? settings.cardSizePhone : settings.cardSize),
            textHeight: textStyle === "under" ? CARD_TEXT_UNDER_HEIGHT : 0,
            render: (model) => {
                // only cards in view are built: one without a cover asks for it now
                if (!model.coverUrl) sources.queueCover(model.id);
                return renderPosterCard(model, card);
            },
        };
    }
}
