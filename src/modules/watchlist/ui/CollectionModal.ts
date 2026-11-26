// The parts of a film's TMDB collection: films in the library open their detail view, missing ones are picked and
// added one after the other.

import { type App, Modal, Notice } from "obsidian";
import { type CardModel, renderPosterCard } from "../../../design-system/PosterCard";
import type { TmdbCollection } from "../../../shared/api/tmdbApi";
import { toIsoDate } from "../../../shared/domain/date";
import { t } from "../../../shared/i18n";
import type { SettingsRead } from "../../settings/exports";
import { type CollectionPart, matchCollection } from "../domain/collectionMatch";
import type { WatchlistRead } from "../services/WatchlistReader";
import { type CardSettings, missingPartCard, toCardModel } from "./cardModel";
import type { AddParts, PartsAdded } from "./collectionAdd";

interface Hosts {
    meta: HTMLElement;
    grid: HTMLElement;
    footer: HTMLElement;
}

export class CollectionModal extends Modal {
    /** TMDB ids of the picked missing parts. */
    private readonly selected = new Set<number>();
    /** Set while the picked parts are added. */
    private progress: { current: number; total: number } | null = null;
    private hosts: Hosts | null = null;
    private offChange: (() => void) | null = null;

    constructor(
        app: App,
        private readonly collection: TmdbCollection,
        private readonly entries: Pick<WatchlistRead, "list" | "get" | "onChange">,
        private readonly settings: Pick<SettingsRead<CardSettings>, "get">,
        private readonly openDetail: (id: string) => void,
        private readonly addParts: AddParts,
        private readonly phone: boolean,
    ) {
        super(app);
    }

    override onOpen(): void {
        this.modalEl.addClass("hoard-collection-modal");
        const root = this.contentEl;
        root.addClass("hoard-collection");
        root.toggleClass("hoard-collection--phone", this.phone);
        const meta = this.renderHeader(root);
        const grid = root.createDiv({ cls: "hoard-collection__grid" });
        const footer = root.createDiv({ cls: "hoard-collection__footer" });
        this.hosts = { meta, grid, footer };
        this.offChange = this.entries.onChange(() => this.paint());
        this.paint();
    }

    override onClose(): void {
        this.offChange?.();
        this.hosts = null;
        this.contentEl.empty();
    }

    /** Poster (gone when it fails to load), name, the count line, returned, and the overview. */
    private renderHeader(root: HTMLElement): HTMLElement {
        const { name, posterUrl, overview } = this.collection;
        const header = root.createDiv({ cls: "hoard-collection__header" });
        if (posterUrl) {
            const cover = header.createDiv({ cls: "hoard-collection__cover" });
            const img = cover.createEl("img", { cls: "hoard-collection__cover-image", attr: { alt: name, decoding: "async" } });
            img.onerror = () => cover.remove();
            img.src = posterUrl;
        }
        const heading = header.createDiv({ cls: "hoard-collection__heading" });
        heading.createEl("h2", { cls: "hoard-collection__name", text: name });
        const meta = heading.createDiv({ cls: "hoard-collection__meta" });
        if (overview) heading.createDiv({ cls: "hoard-collection__overview", text: overview });
        return meta;
    }

    private parts(): CollectionPart[] {
        return matchCollection(this.collection.parts, this.entries.list());
    }

    /** Count line, cards and footer; a part that is no longer missing leaves the selection. */
    private paint(): void {
        const hosts = this.hosts;
        if (!hosts) return;
        const parts = this.parts();
        const missing = new Set(parts.filter((p) => p.ownedId === null).map((p) => p.tmdbId));
        for (const id of this.selected) if (!missing.has(id)) this.selected.delete(id);
        hosts.meta.setText(t("detail.collection.owned", { owned: parts.length - missing.size, total: parts.length }));
        hosts.grid.empty();
        for (const part of parts) hosts.grid.appendChild(this.renderPart(part));
        this.paintFooter(parts);
    }

    private renderPart(part: CollectionPart): HTMLElement {
        const settings = this.settings.get();
        const owned = part.ownedId === null ? undefined : this.entries.get(part.ownedId);
        if (owned) return this.card(toCardModel(owned, settings, toIsoDate(new Date())), () => this.openOwned(owned.id));
        const cell = this.card(missingPartCard(part, settings), () => this.toggle(cell, part.tmdbId));
        cell.addClass("hoard-collection__part--missing");
        this.markSelected(cell, this.selected.has(part.tmdbId));
        return cell;
    }

    private card(model: CardModel, onOpen: () => void): HTMLElement {
        return renderPosterCard(model, { textStyle: "under", menuLabel: "", menu: [], onOpen });
    }

    private markSelected(cell: HTMLElement, selected: boolean): void {
        cell.toggleClass("is-selected", selected);
        cell.setAttribute("aria-pressed", String(selected));
    }

    private openOwned(id: string): void {
        this.close();
        this.openDetail(id);
    }

    private toggle(cell: HTMLElement, tmdbId: number): void {
        if (this.progress) return;
        if (this.selected.has(tmdbId)) this.selected.delete(tmdbId);
        else this.selected.add(tmdbId);
        this.markSelected(cell, this.selected.has(tmdbId));
        this.paintFooter(this.parts());
    }

    /** "Select all" / "Select none" while parts are missing (they act on those only), and the add button. */
    private paintFooter(parts: readonly CollectionPart[]): void {
        const footer = this.hosts?.footer;
        if (!footer) return;
        footer.empty();
        const missing = parts.filter((p) => p.ownedId === null);
        if (missing.length > 0) {
            const all = missing.every((p) => this.selected.has(p.tmdbId));
            const select = footer.createEl("button", { cls: "hoard-collection__select", text: t(all ? "detail.collection.selectNone" : "detail.collection.selectAll"), attr: { type: "button" } });
            select.disabled = this.progress !== null;
            select.addEventListener("click", () => {
                if (all) this.selected.clear();
                else for (const p of missing) this.selected.add(p.tmdbId);
                this.paint();
            });
        }
        const add = footer.createEl("button", { cls: "mod-cta hoard-collection__add", text: this.addLabel(), attr: { type: "button" } });
        add.disabled = this.progress !== null || this.selected.size === 0;
        add.addEventListener("click", () => void this.addSelected(missing));
    }

    private addLabel(): string {
        if (this.progress) return t("detail.collection.adding", this.progress);
        const count = this.selected.size;
        return count > 0 ? t("detail.collection.addCount", { count }) : t("detail.collection.addSelected");
    }

    /** Adds the picked parts with progress on the button, says how it went and clears the selection. */
    private async addSelected(missing: readonly CollectionPart[]): Promise<void> {
        const picked = missing.filter((p) => this.selected.has(p.tmdbId));
        if (picked.length === 0 || this.progress) return;
        this.progress = { current: 1, total: picked.length };
        this.paintFooter(this.parts());
        try {
            const result = await this.addParts(picked, (current, total) => {
                this.progress = { current, total };
                this.paintFooter(this.parts());
            });
            new Notice(this.resultText(result));
            this.selected.clear();
        } catch (e) {
            console.error("[Hoard] could not add the collection parts", e);
        } finally {
            this.progress = null;
            this.paint();
        }
    }

    private resultText({ added, failed }: PartsAdded): string {
        if (added === 0) return t("detail.collection.addFailed");
        if (failed > 0) return t("detail.collection.addedSome", { added, failed });
        return t("detail.collection.added", { count: added, name: this.collection.name });
    }
}

