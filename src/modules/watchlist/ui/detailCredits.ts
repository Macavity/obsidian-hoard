// Studio, director and cast in the detail view: the note's override or the cached names, then the hand-added ones.

import { createIconButton } from "../../../design-system/IconButton";
import { t } from "../../../shared/i18n";
import type { WatchEntry } from "../domain/model";
import { type Credit, shownCredits } from "../domain/shown";
import type { DetailEditor, DetailSources } from "./detailContext";
import { isRefreshing, refreshWithNotice, setBusy } from "./refreshAction";

export type CreditField = "director" | "cast";

/** What a name can be searched as: the credit fields and the studio. */
export type CreditKind = CreditField | "studio";

/** A click on a name. */
export type OnCredit = (kind: CreditKind, name: string) => void;

const STUDIO_LIMIT = 3;
const CREDITS_LIMIT = 4;

const ADDED: Record<CreditField, "addedDirector" | "addedCast"> = { director: "addedDirector", cast: "addedCast" };

interface Row {
    key: CreditField | "studio";
    label: string;
    names: readonly Credit[];
    limit: number;
    /** "+" before the label; absent for the studio. */
    onAdd?: () => void;
}

/** Rows the user opened with "+N more", per credits host; a repaint keeps them open. */
const expandedRows = new WeakMap<HTMLElement, Set<string>>();

function expanded(host: HTMLElement): Set<string> {
    let set = expandedRows.get(host);
    if (!set) {
        set = new Set();
        expandedRows.set(host, set);
    }
    return set;
}

/** The entry without the hand-added `name` (case ignored) in `field`. */
function withoutAdded(e: WatchEntry, field: CreditField, name: string): WatchEntry {
    const key = ADDED[field];
    return { ...e, [key]: e[key].filter((n) => n.trim().toLowerCase() !== name.toLowerCase()) };
}

/** One name, then `separator` ('' after the last), then its "x" when hand-added. */
function renderName(list: HTMLElement, credit: Credit, onClick: () => void, remove: (() => void) | null, separator: string): void {
    const item = list.createSpan({ cls: "hoard-credits__name" });
    const name = item.createEl("button", { cls: "hoard-credits__name-text", text: credit.name, attr: { type: "button" } });
    name.addEventListener("click", onClick);
    // the separator sits right behind the name; the "x" comes after it
    if (separator) item.appendText(separator);
    if (remove) {
        item.addClass("hoard-credits__name--manual");
        const btn = createIconButton(item, { icon: "x", label: t("common.removeItem", { name: credit.name }), cls: "hoard-credits__remove", variant: "sm" });
        btn.addEventListener("click", remove);
    }
}

/** "+N more" shows every name; a row that may close again then offers "Show less". */
function renderToggle(list: HTMLElement, row: Row, open: Set<string>, collapsible: boolean, repaint: () => void): void {
    const hidden = row.names.length - row.limit;
    const isOpen = open.has(row.key);
    if (hidden <= 0 || (isOpen && !collapsible)) return;
    const text = isOpen ? t("detail.credits.less") : t("detail.credits.more", { count: hidden });
    const btn = list.createEl("button", { cls: "hoard-credits__more", text, attr: { type: "button" } });
    btn.addEventListener("click", () => {
        if (isOpen) open.delete(row.key);
        else open.add(row.key);
        repaint();
    });
}

/** The names of `row` (all once opened), "x" on hand-added director and cast names, then the toggle. */
function renderNames(list: HTMLElement, row: Row, open: Set<string>, editor: DetailEditor, onCredit: OnCredit, repaint: () => void): void {
    const key = row.key;
    const shown = open.has(key) ? row.names : row.names.slice(0, row.limit);
    const separator = key === "studio" ? " ·" : ",";
    shown.forEach((credit, i) => {
        const remove = credit.manual && key !== "studio" ? () => void editor.edit((e) => withoutAdded(e, key, credit.name)) : null;
        renderName(list, credit, () => onCredit(key, credit.name), remove, i < shown.length - 1 ? separator : "");
    });
    renderToggle(list, row, open, key !== "studio", repaint);
}

function renderRow(host: HTMLElement, row: Row, editor: DetailEditor, onCredit: OnCredit, repaint: () => void): void {
    const el = host.createDiv({ cls: "hoard-credits__row" });
    const head = el.createDiv({ cls: "hoard-credits__label" });
    if (row.onAdd) {
        const add = createIconButton(head, { icon: "plus", label: row.key === "director" ? t("detail.credits.addDirector") : t("detail.credits.addCast"), cls: "hoard-credits__add", variant: "sm" });
        add.addEventListener("click", row.onAdd);
    }
    head.createSpan({ cls: "hoard-credits__label-text", text: row.label });
    const list = el.createDiv({ cls: "hoard-credits__names" });
    if (row.names.length === 0) list.createSpan({ cls: "hoard-credits__none", text: "—" });
    else renderNames(list, row, expanded(host), editor, onCredit, repaint);
}

const asCredits = (names: readonly string[]): Credit[] => names.map((name) => ({ name, manual: false }));

/** The refresh button for director and cast: fetches them again, never empties them; a notice says how it went. */
export function renderCreditsRefresh(host: HTMLElement, editor: DetailEditor, sources: DetailSources, done: () => void): void {
    const id = editor.current().id;
    const btn = createIconButton(host, { icon: "refresh-cw", label: t("detail.credits.refresh"), cls: "hoard-credits__refresh", variant: "framed" });
    setBusy(btn, isRefreshing(id, "credits"));
    btn.addEventListener("click", () => {
        setBusy(btn, true);
        void refreshWithNotice(id, "credits", () => sources.refresh(id, "credits")).then(done);
    });
}

/** Desktop: the studios under the title, three shown; "+N more" shows the rest. Nothing without a studio. */
export function paintStudio(host: HTMLElement, editor: DetailEditor, sources: DetailSources, onCredit: OnCredit): void {
    host.empty();
    const entry = editor.current();
    const { studio } = shownCredits(entry, sources.data(entry));
    if (studio.length === 0) return;
    const row: Row = { key: "studio", label: "", names: asCredits(studio), limit: STUDIO_LIMIT };
    renderNames(host.createDiv({ cls: "hoard-credits__names" }), row, expanded(host), editor, onCredit, () => paintStudio(host, editor, sources, onCredit));
}

/**
 * Director and cast, four names each with "+N more" / "Show less"; "+" before each label adds a name by hand, "x"
 * removes a hand-added one at once. Desktop starts with the refresh button; the phone starts with the studio row
 * and has the refresh button in the badge row.
 */
export function paintCredits(
    host: HTMLElement,
    editor: DetailEditor,
    sources: DetailSources,
    onAdd: (field: CreditField, saved: () => void) => void,
    onCredit: OnCredit,
    phone: boolean,
): void {
    host.empty();
    const repaint = (): void => paintCredits(host, editor, sources, onAdd, onCredit, phone);
    // after a name was saved, its row shows every name, so the new one is not hidden behind "+N more"
    const showOpen = (key: CreditField): void => {
        expanded(host).add(key);
        repaint();
    };
    const entry = editor.current();
    const shown = shownCredits(entry, sources.data(entry));
    if (phone) {
        if (shown.studio.length > 0) {
            const label = t("detail.credits.studio", { count: shown.studio.length });
            renderRow(host, { key: "studio", label, names: asCredits(shown.studio), limit: STUDIO_LIMIT }, editor, onCredit, repaint);
        }
    } else {
        renderCreditsRefresh(host, editor, sources, repaint);
    }
    renderRow(host, { key: "director", label: t("detail.credits.director"), names: shown.director, limit: CREDITS_LIMIT, onAdd: () => onAdd("director", () => showOpen("director")) }, editor, onCredit, repaint);
    renderRow(host, { key: "cast", label: t("detail.credits.cast"), names: shown.cast, limit: CREDITS_LIMIT, onAdd: () => onAdd("cast", () => showOpen("cast")) }, editor, onCredit, repaint);
}
