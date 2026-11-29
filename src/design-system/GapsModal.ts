import { type App, Modal } from "obsidian";

export interface GapRow {
    id: string;
    /** Already translated or user data, shown as is. */
    title: string;
    kind: string;
    reason: string;
    /** `fillable` can be fetched again, `elsewhere` has to be completed by hand. */
    category: "fillable" | "elsewhere";
    /** True when the reason can be solved in the settings. */
    settingsHint: boolean;
}

export interface GapsModalTexts {
    /** All already translated. */
    title: string;
    fillableHeading: string;
    elsewhereHeading: string;
    /** Label of the fill button for `n` entries. */
    fill(n: number): string;
    openSettings: string;
    empty: string;
}

export interface GapsModalSpec {
    /** The current rows; read again after every change. */
    rows(): readonly GapRow[];
    /** Subscribes to row changes; returns the unsubscribe function. */
    onChange(cb: () => void): () => void;
    onOpenEntry(id: string): void;
    onFill(ids: string[]): void;
    onOpenSettings(): void;
    texts: GapsModalTexts;
}

/** Lists entries with missing data in two groups; a click opens the entry, one button fills all fillable ones. */
class GapsModal extends Modal {
    private unsubscribe: (() => void) | null = null;

    constructor(
        app: App,
        private readonly spec: GapsModalSpec,
    ) {
        super(app);
    }

    override onOpen(): void {
        this.setTitle(this.spec.texts.title);
        this.contentEl.addClass("hoard-gaps");
        this.unsubscribe = this.spec.onChange(() => this.render());
        this.render();
    }

    override onClose(): void {
        this.unsubscribe?.();
        this.unsubscribe = null;
        this.contentEl.empty();
    }

    private render(): void {
        const { contentEl, spec } = this;
        contentEl.empty();
        const rows = spec.rows();
        if (rows.length === 0) {
            contentEl.createDiv({ cls: "hoard-gaps__empty", text: spec.texts.empty });
            return;
        }
        const fillable = rows.filter((r) => r.category === "fillable");
        const elsewhere = rows.filter((r) => r.category === "elsewhere");
        if (fillable.length > 0) this.renderGroup(spec.texts.fillableHeading, fillable, true);
        if (elsewhere.length > 0) this.renderGroup(spec.texts.elsewhereHeading, elsewhere, false);
        if (rows.some((r) => r.settingsHint)) {
            const btn = contentEl.createEl("button", { cls: "hoard-gaps__settings", text: spec.texts.openSettings, attr: { type: "button" } });
            btn.addEventListener("click", () => spec.onOpenSettings());
        }
    }

    private renderGroup(heading: string, rows: readonly GapRow[], withFill: boolean): void {
        const group = this.contentEl.createDiv({ cls: "hoard-gaps__group" });
        const head = group.createDiv({ cls: "hoard-gaps__head" });
        head.createDiv({ cls: "hoard-gaps__heading", text: heading });
        if (withFill) {
            const ids = [...new Set(rows.map((r) => r.id))];
            const btn = head.createEl("button", { cls: "mod-cta hoard-gaps__fill", text: this.spec.texts.fill(ids.length), attr: { type: "button" } });
            btn.addEventListener("click", () => this.spec.onFill(ids));
        }
        for (const r of rows) {
            const el = group.createEl("button", { cls: "hoard-gaps__row", attr: { type: "button" } });
            el.createSpan({ cls: "hoard-gaps__title hoard-ellipsis", text: r.title });
            el.createSpan({ cls: "hoard-gaps__kind", text: r.kind });
            el.createSpan({ cls: "hoard-gaps__reason", text: r.reason });
            el.addEventListener("click", () => {
                this.spec.onOpenEntry(r.id);
                this.close();
            });
        }
    }
}

/** Opens the missing-data dialog; it draws `spec.rows()` again on every `onChange` and unsubscribes when closed. */
export function openGapsModal(app: App, spec: GapsModalSpec): Modal {
    const modal = new GapsModal(app, spec);
    modal.open();
    return modal;
}
