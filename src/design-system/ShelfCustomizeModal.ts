import { type App, Modal } from "obsidian";
import { createIconButton } from "./IconButton";

export interface ShelfRow {
    id: string;
    /** Already translated. */
    label: string;
    enabled: boolean;
}

export interface ShelfCustomizeOptions {
    /** Already translated. */
    title: string;
    hint: string;
    /** Already translated accessible names of the arrow buttons. */
    moveUp: string;
    moveDown: string;
    /** The current shelves in order; read again after every change. */
    rows(): readonly ShelfRow[];
    onToggle(id: string, on: boolean): void;
    onMove(id: string, by: -1 | 1): void;
}

/** Reorder (arrows, more reliable on touch than drag) and toggle shelves; every change is reported at once, there is no Save. */
class ShelfCustomizeModal extends Modal {
    private listEl: HTMLElement | null = null;

    constructor(
        app: App,
        private readonly opts: ShelfCustomizeOptions,
    ) {
        super(app);
    }

    override onOpen(): void {
        this.setTitle(this.opts.title);
        this.contentEl.addClass("hoard-shelf-customize");
        this.contentEl.createDiv({ cls: "hoard-shelf-customize__hint", text: this.opts.hint });
        this.listEl = this.contentEl.createDiv({ cls: "hoard-shelf-customize__list" });
        this.renderList();
    }

    override onClose(): void {
        this.contentEl.empty();
    }

    private renderList(): void {
        const list = this.listEl;
        if (!list) return;
        list.empty();
        const rows = this.opts.rows();
        rows.forEach((row, i) => this.renderRow(list, row, i, rows.length));
    }

    private renderRow(list: HTMLElement, row: ShelfRow, index: number, count: number): void {
        const el = list.createDiv({ cls: "hoard-shelf-customize__row" });
        el.createSpan({ cls: "hoard-shelf-customize__name hoard-ellipsis", text: row.label });
        const controls = el.createDiv({ cls: "hoard-shelf-customize__controls hoard-controls" });
        this.renderMove(controls, "chevron-up", this.opts.moveUp, index === 0, () => this.opts.onMove(row.id, -1));
        this.renderMove(controls, "chevron-down", this.opts.moveDown, index === count - 1, () => this.opts.onMove(row.id, 1));
        const toggle = controls.createEl("label", { cls: "checkbox-container hoard-shelf-customize__toggle" });
        toggle.toggleClass("is-enabled", row.enabled);
        const input = toggle.createEl("input", { attr: { type: "checkbox", "aria-label": row.label } });
        input.checked = row.enabled;
        input.addEventListener("change", () => {
            this.opts.onToggle(row.id, input.checked);
            this.renderList();
        });
    }

    private renderMove(parent: HTMLElement, icon: string, label: string, disabled: boolean, onClick: () => void): void {
        const btn = createIconButton(parent, { icon, label, variant: "framed", cls: "hoard-shelf-customize__move" });
        btn.disabled = disabled;
        btn.addEventListener("click", () => {
            onClick();
            this.renderList();
        });
    }
}

/** Opens the shelf dialog; the list is drawn from `opts.rows()` again after every move or toggle. */
export function openShelfCustomize(app: App, opts: ShelfCustomizeOptions): void {
    new ShelfCustomizeModal(app, opts).open();
}
