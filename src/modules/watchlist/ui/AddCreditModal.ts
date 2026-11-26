import { type App, Modal } from "obsidian";
import { createIconButton } from "../../../design-system/IconButton";
import { t } from "../../../shared/i18n";
import type { PoolField, PoolName } from "../domain/creditPool";

export interface AddCreditOptions {
    field: PoolField;
    /** The hand-added names of the entry; the staging list starts with them. */
    staged: readonly string[];
    /** The names matching `query`; `staged` is what the dialog holds now, on top of what the entry shows. */
    pool(query: string, staged: readonly string[]): PoolName[];
    /** Stores the staged names; false when nothing was written, so the dialog stays open. */
    onSave(names: string[]): Promise<boolean>;
    phone: boolean;
}

/** One line of the result list. */
interface Row {
    name: string;
    meta: string;
    isNew: boolean;
    present: boolean;
}

const sameName = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Adds director or cast names by hand: search the names of the other titles or type a new one, stage them on the
 * right, save them all at once. The staging list starts with the hand-added names, so the same dialog removes them.
 */
export class AddCreditModal extends Modal {
    private readonly initial: string[];
    private staged: string[];
    private query = "";
    private focused = -1;
    private input: HTMLInputElement | null = null;
    private results: HTMLElement | null = null;
    private chips: HTMLElement | null = null;
    private saveBtn: HTMLButtonElement | null = null;

    constructor(
        app: App,
        private readonly opts: AddCreditOptions,
    ) {
        super(app);
        this.initial = [...opts.staged];
        this.staged = [...opts.staged];
    }

    override onOpen(): void {
        const director = this.opts.field === "director";
        this.setTitle(t(director ? "detail.addCredit.titleDirector" : "detail.addCredit.titleCast"));
        const root = this.contentEl;
        root.addClass("hoard-credit-dialog");
        root.toggleClass("hoard-credit-dialog--phone", this.opts.phone);
        root.createDiv({ cls: "hoard-credit-dialog__info", text: t("detail.addCredit.info") });
        const panes = root.createDiv({ cls: "hoard-credit-dialog__panes" });
        this.buildSearch(panes.createDiv({ cls: "hoard-credit-dialog__pane" }));
        this.buildStaging(panes.createDiv({ cls: "hoard-credit-dialog__pane" }));
        this.buildButtons(root.createDiv({ cls: "hoard-credit-dialog__buttons" }));
        this.paintResults();
        this.paintChips();
        this.input?.focus();
    }

    override onClose(): void {
        this.contentEl.empty();
    }

    private buildSearch(pane: HTMLElement): void {
        const input = pane.createEl("input", { cls: "hoard-credit-dialog__input", attr: { type: "text", placeholder: t("detail.addCredit.placeholder") } });
        input.addEventListener("input", () => {
            this.query = input.value;
            this.focused = -1;
            this.paintResults();
        });
        input.addEventListener("keydown", (e) => this.onKey(e));
        this.input = input;
        this.results = pane.createDiv({ cls: "hoard-credit-dialog__results" });
    }

    private buildStaging(pane: HTMLElement): void {
        pane.createDiv({ cls: "hoard-credit-dialog__pane-title", text: t("detail.addCredit.toAdd") });
        this.chips = pane.createDiv({ cls: "hoard-credit-dialog__chips" });
    }

    private buildButtons(host: HTMLElement): void {
        host.createEl("button", { text: t("common.cancel"), attr: { type: "button" } }).addEventListener("click", () => this.close());
        this.saveBtn = host.createEl("button", { cls: "mod-cta", attr: { type: "button" } });
        this.saveBtn.addEventListener("click", () => void this.save());
    }

    private rows(): Row[] {
        const text = this.query.trim();
        if (!text) return [];
        const hits = this.opts.pool(text, this.staged);
        const rows = hits.map((hit) => ({ name: hit.name, meta: this.metaOf(hit), isNew: false, present: hit.present }));
        if (hits.some((hit) => sameName(hit.name, text))) return rows;
        const meta = t(this.opts.field === "director" ? "detail.addCredit.newDirector" : "detail.addCredit.newCast");
        return [{ name: text, meta, isNew: true, present: this.staged.some((n) => sameName(n, text)) }, ...rows];
    }

    /** "Director in N titles · Cast in N titles", the edited field first. */
    private metaOf(hit: PoolName): string {
        const own = { field: this.opts.field, count: hit.inField };
        const other = { field: this.opts.field === "director" ? "cast" : "director", count: hit.total - hit.inField };
        return [own, other]
            .filter((p) => p.count > 0)
            .map((p) => t(p.field === "director" ? "detail.addCredit.directorIn" : "detail.addCredit.castIn", { count: p.count }))
            .join(" · ");
    }

    private paintResults(): void {
        const list = this.results;
        if (!list) return;
        list.empty();
        const rows = this.rows();
        if (!this.query.trim()) {
            list.createDiv({ cls: "hoard-credit-dialog__hint", text: t("detail.addCredit.startTyping") });
            return;
        }
        let selectable = 0;
        for (const row of rows) {
            const index = row.present ? -1 : selectable++;
            this.paintRow(list, row, index);
        }
    }

    private paintRow(list: HTMLElement, row: Row, index: number): void {
        const el = list.createDiv({ cls: "hoard-credit-dialog__result" });
        el.toggleClass("hoard-credit-dialog__result--new", row.isNew);
        el.toggleClass("hoard-credit-dialog__result--focused", index >= 0 && index === this.focused);
        el.createDiv({ cls: "hoard-credit-dialog__result-name", text: row.isNew ? t("detail.addCredit.addNamed", { name: row.name }) : row.name });
        el.createDiv({ cls: "hoard-credit-dialog__result-meta", text: row.present ? t("detail.addCredit.present") : row.meta });
        if (row.present) {
            el.addClass("is-disabled");
            return;
        }
        el.dataset.name = row.name;
        // mousedown, not click: staging must not take the focus from the field
        el.addEventListener("mousedown", (e) => {
            e.preventDefault();
            this.stage(row.name);
        });
    }

    private selectable(): HTMLElement[] {
        return Array.from(this.results?.querySelectorAll<HTMLElement>(".hoard-credit-dialog__result:not(.is-disabled)") ?? []);
    }

    private onKey(e: KeyboardEvent): void {
        const items = this.selectable();
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            if (items.length === 0) return;
            e.preventDefault();
            this.focused = e.key === "ArrowDown" ? Math.min(this.focused + 1, items.length - 1) : Math.max(this.focused - 1, 0);
            items.forEach((item, i) => item.toggleClass("hoard-credit-dialog__result--focused", i === this.focused));
            items[this.focused]?.scrollIntoView({ block: "nearest" });
        } else if (e.key === "Enter") {
            const name = items[Math.max(this.focused, 0)]?.dataset.name;
            if (!name) return;
            e.preventDefault();
            this.stage(name);
        }
    }

    private stage(name: string): void {
        if (this.staged.some((n) => sameName(n, name))) return;
        this.staged.push(name);
        this.query = "";
        this.focused = -1;
        if (this.input) {
            this.input.value = "";
            this.input.focus();
        }
        this.paintResults();
        this.paintChips();
    }

    private unstage(name: string): void {
        this.staged = this.staged.filter((n) => n !== name);
        this.paintResults();
        this.paintChips();
    }

    private paintChips(): void {
        const host = this.chips;
        if (!host) return;
        host.empty();
        if (this.staged.length === 0) host.createDiv({ cls: "hoard-credit-dialog__hint", text: t("detail.addCredit.nothingStaged") });
        for (const name of this.staged) {
            const chip = host.createDiv({ cls: "hoard-credit-dialog__chip" });
            chip.createSpan({ cls: "hoard-credit-dialog__chip-name", text: name });
            const remove = createIconButton(chip, { icon: "x", label: t("common.removeItem", { name }), cls: "hoard-credit-dialog__chip-remove", variant: "sm" });
            remove.addEventListener("click", () => this.unstage(name));
        }
        this.paintSave();
    }

    /** Enabled only when the list differs from the stored one; "Add all (N)" with new names, else "Save changes". */
    private paintSave(): void {
        const btn = this.saveBtn;
        if (!btn) return;
        const added = this.staged.filter((n) => !this.initial.some((i) => sameName(i, n))).length;
        const removed = this.initial.filter((i) => !this.staged.some((n) => sameName(i, n))).length;
        btn.textContent = added > 0 ? t("detail.addCredit.addAll", { count: added }) : t("edit.saveChanges");
        btn.disabled = added === 0 && removed === 0;
    }

    private async save(): Promise<void> {
        if (this.saveBtn) this.saveBtn.disabled = true;
        // a save that throws must not leave the button disabled
        const saved = await this.opts.onSave([...this.staged]).catch((e: unknown) => {
            console.error("[Hoard] could not save the credits", e);
            return false;
        });
        if (saved) this.close();
        else this.paintSave();
    }
}
