// The watchlist tab: a header with "+" and a windowed grid of poster cards, newest first.

import { setIcon } from "obsidian";
import { CardGrid, type CardGridOptions, cardSizeToMinWidth } from "../../../design-system/CardGrid";
import { createIconButton } from "../../../design-system/IconButton";
import { CARD_TEXT_UNDER_HEIGHT, renderPosterCard } from "../../../design-system/PosterCard";
import { toIsoDate } from "../../../shared/domain/date";
import { t } from "../../../shared/i18n";
import type { ReadonlySettings, SettingsRead } from "../../settings/exports";
import type { RefreshOutcome } from "../services/SourceRefreshService";
import type { WatchlistRead } from "../services/WatchlistReader";
import { type CardSettings, orderNewestFirst, toCardModel } from "./cardModel";
import { refreshWithNotice } from "./refreshAction";

/** The settings the tab reads. */
export type TabSettings = CardSettings & Pick<ReadonlySettings, "cardSize" | "cardSizePhone" | "cardTextStyle">;

/** Where a card and "+" lead: the detail view, the edit form and the add form. */
export interface WatchlistOpeners {
    openDetail(id: string): void;
    openEdit(id: string): void;
    openAdd(): void;
}

/** What a card asks of the sources: a missing cover, and the refreshes of its menu. */
export interface CardSources {
    /** A card without a cover came into view. */
    queueCover(id: string): void;
    refresh(id: string, what: "poster" | "rating"): Promise<RefreshOutcome>;
}

export class WatchlistTab {
    private readonly body: HTMLElement;
    private readonly grid: CardGrid;
    private readonly unsubscribe: Array<() => void>;
    private emptyEl: HTMLElement | null = null;
    private optionsKey = "";

    constructor(
        private readonly host: HTMLElement,
        private readonly entries: WatchlistRead,
        private readonly settings: SettingsRead<TabSettings>,
        private readonly openers: WatchlistOpeners,
        private readonly isPhone: () => boolean,
        private readonly sources: CardSources,
    ) {
        host.addClass("hoard-watchlist");
        this.renderHeader(host.createDiv({ cls: "hoard-watchlist__header" }));
        this.body = host.createDiv({ cls: "hoard-watchlist__body" });
        this.grid = new CardGrid(this.body, this.gridOptions());
        this.unsubscribe = [entries.onChange(() => this.render()), settings.onChange(() => this.render())];
        this.render();
    }

    destroy(): void {
        for (const off of this.unsubscribe.splice(0)) off();
        this.grid.destroy();
        this.host.empty();
        this.host.removeClass("hoard-watchlist");
    }

    /** On the phone "+" is an icon with an accessible name; elsewhere it carries its label. */
    private renderHeader(header: HTMLElement): void {
        const label = t("list.add");
        let btn: HTMLButtonElement;
        if (this.isPhone()) {
            btn = createIconButton(header, { icon: "plus", label, cls: "hoard-watchlist__add hoard-watchlist__add--icon", variant: "framed" });
        } else {
            btn = header.createEl("button", { cls: "hoard-watchlist__add mod-cta", attr: { type: "button" } });
            setIcon(btn.createSpan({ cls: "hoard-watchlist__add-icon" }), "plus");
            btn.createSpan({ text: label });
        }
        btn.addEventListener("click", () => this.openers.openAdd());
    }

    /** Redraws in place: the grid keeps its scroll position. */
    private render(): void {
        const settings = this.settings.get();
        const options = this.gridOptions();
        const key = `${options.minCardWidth}|${options.textHeight ?? 0}`;
        if (key !== this.optionsKey) {
            this.optionsKey = key;
            this.grid.setOptions(options);
        }
        const today = toIsoDate(new Date());
        const models = orderNewestFirst(this.entries.list()).map((e) => toCardModel(e, settings, today));
        this.toggleEmpty(models.length === 0);
        this.grid.setItems(models);
    }

    private gridOptions(): CardGridOptions {
        const settings = this.settings.get();
        const textStyle = settings.cardTextStyle;
        const refresh = (what: "poster" | "rating") => (id: string): void => {
            void refreshWithNotice(id, what, () => this.sources.refresh(id, what));
        };
        const menu = [
            { label: t("list.card.edit"), run: (id: string) => this.openers.openEdit(id) },
            { label: t("list.card.refreshPoster"), run: refresh("poster") },
            { label: t("list.card.refreshRating"), run: refresh("rating") },
        ];
        return {
            minCardWidth: cardSizeToMinWidth(this.isPhone() ? settings.cardSizePhone : settings.cardSize),
            textHeight: textStyle === "under" ? CARD_TEXT_UNDER_HEIGHT : 0,
            render: (model) => {
                // the grid builds only the cards in view: one without a cover asks for it now
                if (!model.coverUrl) this.sources.queueCover(model.id);
                return renderPosterCard(model, { textStyle, menuLabel: t("list.card.moreActions"), onOpen: (id) => this.openers.openDetail(id), menu });
            },
        };
    }

    private toggleEmpty(empty: boolean): void {
        if (!empty) {
            this.emptyEl?.remove();
            this.emptyEl = null;
            return;
        }
        if (this.emptyEl) return;
        this.emptyEl = this.body.createDiv({ cls: "hoard-watchlist__empty" });
        setIcon(this.emptyEl.createDiv({ cls: "hoard-watchlist__empty-icon" }), "film");
        this.emptyEl.createEl("p", { cls: "hoard-watchlist__empty-text", text: t("list.empty") });
    }
}
