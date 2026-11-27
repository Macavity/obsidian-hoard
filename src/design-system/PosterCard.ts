// PosterCard: the poster card of a card grid (`hoard-card`). Letter placeholder, cover image,
// status badge, corner icon, title / type badge / year / progress bar, a ⋮ menu, and a selected
// state. It knows no Type: the
// caller resolves every label and colour into a CardModel.

import { setIcon } from "obsidian";
import { createIconButton } from "./IconButton";
import { isInside } from "./isInside";
import { isWebAddress } from "../shared/domain/webAddress";
import { renderTypeBadge } from "./TypeBadge";

export interface CardModel {
    id: string;
    title: string;
    /** Shown beside the type badge; empty for none. */
    year: string;
    /** Loaded only when it is an http or https address. */
    coverUrl: string;
    /** Undefined: no type badge. */
    badge?: { text: string; color: string; colored: boolean };
    /** Muted text in the meta line after the year, e.g. the author; empty or undefined for none. */
    subtitle?: string;
    status?: { text: string; color: string };
    /** 0..100, clamped; undefined = no progress bar. */
    progress?: number;
    /** The bar's colour; undefined = the accent. */
    progressColor?: string;
    /** The progress in words at the end of the meta line, e.g. "Ch. 5/10". */
    progressText?: string;
    placeholderColor: string;
    /** Drawn on the placeholder instead of the title's first letter. */
    placeholderIcon?: string;
    /** Icon marker in the poster's top corner (e.g. a filled heart); `label` is its accessible name. */
    corner?: { icon: string; label: string };
    /** Selection mode: true/false shows the state (`is-selected`, `aria-pressed`); undefined = not selecting. */
    selected?: boolean;
}

export interface CardMenuItem {
    label: string;
    run(id: string): void;
}

export interface PosterCardOptions {
    /** `under`: text block below the poster inside a cell; `inside`: overlay at the poster's bottom. */
    textStyle: "under" | "inside";
    /** Accessible name of the ⋮ button, already translated. */
    menuLabel: string;
    onOpen(id: string): void;
    /** Empty for no ⋮ button. */
    menu: readonly CardMenuItem[];
    /** Menu per card; replaces `menu` when set. Empty for no ⋮ button. */
    menuFor?(model: CardModel): readonly CardMenuItem[];
}

/** Height (px) of the text block under the poster in `under` mode; must match `.hoard-card__info` in card.css. */
export const CARD_TEXT_UNDER_HEIGHT = 54;

/** Builds a card. Returns its root: the card itself, or in `under` mode the cell holding card and text. */
export function renderPosterCard(model: CardModel, opts: PosterCardOptions): HTMLElement {
    const cell = opts.textStyle === "under" ? createDiv({ cls: "hoard-card__cell" }) : null;
    const card = cell ? cell.createDiv({ cls: "hoard-card" }) : createDiv({ cls: "hoard-card" });
    const root = cell ?? card;
    root.dataset.id = model.id;

    renderPoster(card, model);
    if (model.status) renderStatus(card, model.status);
    if (model.corner) renderCorner(card, model.corner);
    renderText(cell ? cell.createDiv({ cls: "hoard-card__info" }) : card.createDiv({ cls: "hoard-card__overlay" }), model);
    const menu = opts.menuFor ? opts.menuFor(model) : opts.menu;
    if (menu.length > 0) renderMenuButton(card, model.id, opts.menuLabel, menu);
    if (model.selected !== undefined) markSelection(root, model.selected);

    makeOpenable(root, () => opts.onOpen(model.id));
    return root;
}

function renderCorner(card: HTMLElement, corner: NonNullable<CardModel["corner"]>): void {
    card.addClass("has-corner");
    const el = card.createSpan({ cls: "hoard-card__corner", attr: { role: "img", "aria-label": corner.label } });
    setIcon(el, corner.icon);
}

/** In selection mode the card is a toggle: the class drives the look, aria-pressed the meaning. */
function markSelection(root: HTMLElement, selected: boolean): void {
    root.toggleClass("is-selected", selected);
    root.setAttr("role", "button");
    root.setAttr("aria-pressed", String(selected));
}

function renderPoster(card: HTMLElement, model: CardModel): void {
    const placeholder = card.createDiv({ cls: "hoard-card__placeholder" });
    placeholder.setCssProps({ "--hoard-card-placeholder-color": model.placeholderColor });
    if (model.placeholderIcon) setIcon(placeholder.createSpan({ cls: "hoard-card__placeholder-icon" }), model.placeholderIcon);
    else placeholder.createSpan({ text: (model.title.trim().charAt(0) || "?").toUpperCase() });
    if (!isWebAddress(model.coverUrl)) return;

    const img = card.createEl("img", { cls: "hoard-card__poster hoard-cover-fill" });
    img.alt = model.title;
    // decode off the main thread; the placeholder covers the extra frame
    img.decoding = "async";
    // reveal synchronously: an <img> paints nothing until its data arrives, so the placeholder still
    // covers a slow load. Attach onerror before src so a cached failure still fires.
    img.onerror = () => card.removeClass("has-poster");
    card.addClass("has-poster");
    img.src = model.coverUrl;
}

function renderStatus(card: HTMLElement, status: NonNullable<CardModel["status"]>): void {
    const badge = card.createSpan({ cls: "hoard-card__status", text: status.text });
    badge.setCssProps({ "--hoard-card-status-color": status.color });
}

function renderText(host: HTMLElement, model: CardModel): void {
    host.createSpan({ cls: "hoard-card__title", text: model.title });
    renderMeta(host.createDiv({ cls: "hoard-card__meta" }), model);
    if (model.progress === undefined) return;
    const width = Math.max(0, Math.min(100, model.progress));
    const bar = host.createDiv({ cls: "hoard-card__progress" });
    const fill = bar.createDiv({ cls: "hoard-card__progress-fill" });
    fill.setCssProps({ "--hoard-card-progress-width": `${width}%` });
    if (model.progressColor) fill.setCssProps({ "--hoard-card-progress-color": model.progressColor });
}

/** Type badge, year, subtitle and progress text, each only when there is one. */
function renderMeta(meta: HTMLElement, model: CardModel): void {
    if (model.badge) meta.appendChild(renderTypeBadge(model.badge.text, model.badge.color, model.badge.colored));
    if (model.year) meta.createSpan({ cls: "hoard-card__year", text: model.year });
    if (model.subtitle) meta.createSpan({ cls: "hoard-card__subtitle", text: model.subtitle });
    if (model.progressText) meta.createSpan({ cls: "hoard-card__progress-text", text: model.progressText });
}

function makeOpenable(root: HTMLElement, open: () => void): void {
    root.setAttr("tabindex", "0");
    root.addEventListener("click", open);
    root.addEventListener("keydown", (e) => {
        if (e.target !== root || (e.key !== "Enter" && e.key !== " ")) return;
        e.preventDefault();
        open();
    });
}

function renderMenuButton(card: HTMLElement, id: string, label: string, items: readonly CardMenuItem[]): void {
    const btn = createIconButton(card, { icon: "more-vertical", label, cls: "hoard-card__menu-btn" });
    btn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleCardMenu(card, btn, id, items);
    });
}

/** The open card menu per document: opening another closes it, so at most one is open. */
const openMenus = new WeakMap<Document, { card: HTMLElement; close: () => void }>();

function toggleCardMenu(card: HTMLElement, anchor: HTMLElement, id: string, items: readonly CardMenuItem[]): void {
    const doc = card.ownerDocument;
    const open = openMenus.get(doc);
    open?.close();
    if (open?.card === card) return;
    openCardMenu(card, anchor, id, items);
}

/** Opens the ⋮ menu inside the card; any click outside it closes it. */
function openCardMenu(card: HTMLElement, anchor: HTMLElement, id: string, items: readonly CardMenuItem[]): void {
    const doc = card.ownerDocument;
    const menu = card.createDiv({ cls: "hoard-card-menu", attr: { role: "menu" } });
    // the menu sits inside the clickable card: a click on its padding must not open the card
    menu.addEventListener("click", (e) => e.stopPropagation());

    const close = (): void => {
        menu.remove();
        doc.removeEventListener("click", onDocClick, true);
        if (openMenus.get(doc)?.close === close) openMenus.delete(doc);
    };
    const onDocClick = (e: MouseEvent): void => {
        const target = e.target;
        if (target === anchor || isInside(menu, target)) return;
        close();
    };
    // the click that opened the menu has passed the document's capture phase already, so it cannot close it
    doc.addEventListener("click", onDocClick, true);
    openMenus.set(doc, { card, close });

    for (const item of items) {
        const el = menu.createDiv({ cls: "hoard-card-menu__item", text: item.label, attr: { role: "menuitem" } });
        el.addEventListener("click", (e) => {
            e.stopPropagation();
            close();
            item.run(id);
        });
    }
}
