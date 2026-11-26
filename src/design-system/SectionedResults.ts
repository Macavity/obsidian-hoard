// SectionedResults: search hits grouped into collapsible sections that load and fail independently. It
// knows nothing about what a section stands for; the caller names the sections and renders the items.

import { t } from "../shared/i18n";

/** One section of the result list; `key` identifies it, `label` is its header text. */
export interface ResultSectionSpec {
    key: string;
    label: string;
}

export interface SectionedResultsConfig<T> {
    /** Renders one item into `host`; call `select(itemEl)` when the user picks it. */
    renderItem(host: HTMLElement, item: T, select: (itemEl: HTMLElement) => void): HTMLElement;
    onSelect(sectionKey: string, item: T): void;
    /** One column instead of the grid (the phone). */
    list?: boolean;
}

export interface SectionedResults<T> {
    mount(parent: HTMLElement): void;
    /** The order is the display order; resets every section (hidden until it gets a state). */
    setSections(sections: readonly ResultSectionSpec[]): void;
    setLoading(key: string): void;
    /** An empty list hides the section. */
    setResults(key: string, items: readonly T[]): void;
    setError(key: string, message: string): void;
    destroy(): void;
}

interface SectionView {
    el: HTMLElement;
    items: HTMLElement;
}

export function createSectionedResults<T>(config: SectionedResultsConfig<T>): SectionedResults<T> {
    let root: HTMLElement | null = null;
    let specs: readonly ResultSectionSpec[] = [];
    const views = new Map<string, SectionView>();

    function buildSection(parent: HTMLElement, spec: ResultSectionSpec): void {
        const el = parent.createDiv({ cls: "hoard-result-sections__section", attr: { "data-section": spec.key } });
        const header = el.createDiv({
            cls: "hoard-result-sections__header",
            attr: { role: "button", tabindex: "0", "aria-expanded": "true" },
        });
        header.createSpan({ cls: "hoard-result-sections__chevron", text: "▾" });
        header.createSpan({ cls: "hoard-result-sections__label", text: spec.label });
        let collapsed = false;
        const toggle = (): void => {
            collapsed = !collapsed;
            el.toggleClass("is-collapsed", collapsed);
            header.setAttribute("aria-expanded", String(!collapsed));
        };
        header.addEventListener("click", toggle);
        header.addEventListener("keydown", (e) => {
            if (e.key !== "Enter" && e.key !== " ") return;
            e.preventDefault();
            toggle();
        });
        const items = el.createDiv({ cls: "hoard-result-sections__items" });
        el.hide();
        views.set(spec.key, { el, items });
    }

    function build(): void {
        views.clear();
        if (!root) return;
        root.empty();
        for (const spec of specs) buildSection(root, spec);
    }

    function select(key: string, item: T, itemEl: HTMLElement): void {
        for (const { items } of views.values()) {
            for (const child of Array.from(items.children)) child.removeClass("is-selected");
        }
        itemEl.addClass("is-selected");
        config.onSelect(key, item);
    }

    /** Clears a section and shows it; undefined for a key no section has. */
    function open(key: string): SectionView | undefined {
        const view = views.get(key);
        if (!view) return undefined;
        view.items.empty();
        view.el.show();
        return view;
    }

    return {
        mount(parent) {
            root = parent.createDiv({ cls: config.list ? "hoard-result-sections hoard-result-sections--list" : "hoard-result-sections" });
            build();
        },
        setSections(sections) {
            specs = sections;
            build();
        },
        setLoading(key) {
            open(key)?.items.createDiv({ cls: "hoard-result-sections__message", text: t("common.searching") });
        },
        setResults(key, items) {
            const view = open(key);
            if (!view) return;
            if (items.length === 0) {
                view.el.hide();
                return;
            }
            for (const item of items) config.renderItem(view.items, item, (itemEl) => select(key, item, itemEl));
        },
        setError(key, text) {
            const msg = open(key)?.items.createDiv({ cls: "hoard-result-sections__message hoard-result-sections__message--error" });
            msg?.createSpan({ cls: "hoard-result-sections__icon", text: "⚠" });
            msg?.createSpan({ text });
        },
        destroy() {
            root?.remove();
            root = null;
            views.clear();
            specs = [];
        },
    };
}
