// The volume section of the detail view: a grid of volumes to tick, "all" and "none", add, and name, release date
// and remove for every volume (spec: Detail, volume mode).

import { setIcon, setTooltip } from "obsidian";
import { type DatePickerHandle, createDatePicker } from "../../../design-system/DatePicker";
import { type DateFormat, formatDate, isFuture } from "../../../shared/domain/date";
import { t } from "../../../shared/i18n";
import type { Volume } from "../domain/model";

export interface VolumeGridOptions {
    /** The volumes as shown now; read on every repaint, since each click replaces them. */
    volumes: () => readonly Volume[];
    today: () => string;
    dateFormat: () => DateFormat;
    onToggle: (index: number) => void;
    onFill: () => void;
    onClear: () => void;
    onAdd: () => void;
    onRemove: (index: number) => void;
    onName: (index: number, name: string) => void;
    onReleaseDate: (index: number, iso: string) => void;
}

export interface VolumeGrid {
    /** Repaints from `volumes()`; volumes added or removed rebuild the editing rows. */
    refresh(): void;
    /** Closes the calendars. */
    destroy(): void;
}

function button(host: HTMLElement, cls: string, text: string, label: string, onClick: () => void): HTMLButtonElement {
    const el = host.createEl("button", { cls, text, attr: { "type": "button", "aria-label": label } });
    setTooltip(el, label);
    el.addEventListener("click", onClick);
    return el;
}

/** One cell per volume: its number, "✓" once read; a volume not yet released shows its date and cannot be ticked. */
function paintCell(cell: HTMLButtonElement, volume: Volume, index: number, opts: VolumeGridOptions): void {
    const upcoming = isFuture(volume.releaseDate, opts.today());
    cell.disabled = upcoming;
    cell.toggleClass("is-read", volume.read && !upcoming);
    cell.toggleClass("is-upcoming", upcoming);
    cell.textContent = volume.read && !upcoming ? "✓" : String(index + 1);
    const label = upcoming ? t("comics.detail.volumes.releases", { name: volume.name, date: formatDate(volume.releaseDate, opts.dateFormat()) }) : volume.name;
    cell.setAttribute("aria-label", label);
    cell.setAttribute("aria-pressed", volume.read && !upcoming ? "true" : "false");
    setTooltip(cell, label);
}

/** The editing row of one volume: name, release date, remove. */
class VolumeRow {
    private readonly name: HTMLInputElement;
    private readonly date: DatePickerHandle;
    private readonly remove: HTMLButtonElement;

    constructor(host: HTMLElement, volume: Volume, index: number, opts: VolumeGridOptions) {
        const row = host.createDiv({ cls: "hoard-volume-grid__row hoard-flex-row" });
        const num = index + 1;
        this.name = row.createEl("input", {
            cls: "hoard-volume-grid__name",
            attr: { "type": "text", "data-field": "volume-name", "aria-label": t("comics.detail.volumes.name", { num }) },
        });
        this.name.value = volume.name;
        this.name.addEventListener("change", () => {
            const text = this.name.value.trim();
            if (text && text !== opts.volumes()[index]?.name) opts.onName(index, text);
            else this.name.value = opts.volumes()[index]?.name ?? "";
        });
        this.date = createDatePicker(row, {
            value: volume.releaseDate,
            format: opts.dateFormat(),
            lenient: true,
            label: t("comics.detail.volumes.releaseDate", { num }),
            onChange: (iso) => opts.onReleaseDate(index, iso),
        });
        this.remove = button(row, "hoard-volume-grid__remove", "", "", () => opts.onRemove(index));
        this.remove.setAttribute("data-action", "volume-remove");
        setIcon(this.remove, "x");
        this.show(volume);
    }

    private labelRemove(name: string): void {
        const label = t("comics.detail.volumes.remove", { name });
        this.remove.setAttribute("aria-label", label);
        setTooltip(this.remove, label);
    }

    show(volume: Volume): void {
        if (this.name !== this.name.ownerDocument.activeElement) this.name.value = volume.name;
        this.date.setValue(volume.releaseDate);
        this.labelRemove(volume.name);
    }

    destroy(): void {
        this.date.destroy();
    }
}

/** Renders the section into `host`. */
export function renderVolumeGrid(host: HTMLElement, opts: VolumeGridOptions): VolumeGrid {
    const bar = host.createDiv({ cls: "hoard-volume-grid__bar" });
    bar.createSpan({ cls: "hoard-detail__label", text: t("comics.detail.volumes.label") });
    const actions = bar.createDiv({ cls: "hoard-volume-grid__actions" });
    button(actions, "hoard-volume-grid__all", t("comics.detail.volumes.all"), t("comics.detail.volumes.markAll"), opts.onFill).setAttribute("data-action", "volumes-all");
    button(actions, "hoard-volume-grid__none", t("comics.detail.volumes.none"), t("comics.detail.volumes.clearAll"), opts.onClear).setAttribute("data-action", "volumes-none");
    button(actions, "hoard-volume-grid__add", t("comics.detail.volumes.add"), t("comics.detail.volumes.add"), opts.onAdd).setAttribute("data-action", "volume-add");
    const grid = host.createDiv({ cls: "hoard-volume-grid" });
    const edit = host.createEl("details", { cls: "hoard-volume-grid__edit" });
    edit.createEl("summary", { text: t("comics.detail.volumes.edit") });
    const rows = edit.createDiv({ cls: "hoard-volume-grid__rows" });
    let cells: HTMLButtonElement[] = [];
    let editors: VolumeRow[] = [];
    const rebuild = (volumes: readonly Volume[]): void => {
        for (const e of editors) e.destroy();
        grid.empty();
        rows.empty();
        cells = volumes.map((_, i) => {
            const cell = grid.createEl("button", { cls: "hoard-volume-grid__cell hoard-tick-cell", attr: { type: "button" } });
            cell.addEventListener("click", () => opts.onToggle(i));
            return cell;
        });
        editors = volumes.map((v, i) => new VolumeRow(rows, v, i, opts));
    };
    const refresh = (): void => {
        const volumes = opts.volumes();
        if (volumes.length !== cells.length) rebuild(volumes);
        volumes.forEach((v, i) => {
            const cell = cells[i];
            if (cell) paintCell(cell, v, i, opts);
            editors[i]?.show(v);
        });
    };
    refresh();
    return { refresh, destroy: () => editors.forEach((e) => e.destroy()) };
}
