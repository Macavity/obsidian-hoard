import { isInside } from "./isInside";
import { excludeAllOptions, includeAllOptions, isSectionAllIncluded, toggleSectionAll, type DraftSection } from "./filterDraft";

export interface FilterOption {
    value: string;
    /** Already translated. */
    label: string;
}

export interface FilterSectionSpec {
    id: string;
    /** Already translated. */
    label: string;
    options: readonly FilterOption[];
    /** A boolean row that replaces the section's excludes, e.g. "Recently arrived" or "Empty". */
    exclusive?: { id: string; label: string };
}

/** What the panel edits: the excluded option values per section id, the ticked exclusives, the favourites flag. */
export interface FilterDraft {
    excludes: Record<string, Set<string>>;
    exclusives: Set<string>;
    favoritesOnly: boolean;
}

/** Every text is already translated. */
export interface FilterPanelTexts {
    selectAll: string;
    deselectAll: string;
    save: string;
    delete: string;
    favorites: string;
    all: string;
    apply: string;
}

export interface FilterPanelOptions {
    sections: readonly FilterSectionSpec[];
    /** The panel works on a copy; the caller's draft stays untouched. */
    draft: FilterDraft;
    /** A preset exists: the button reads Delete instead of Save. */
    hasPreset: boolean;
    texts: FilterPanelTexts;
    onApply(draft: FilterDraft): void;
    onSavePreset(draft: FilterDraft): void;
    onDeletePreset(): void;
}

const MARGIN = 8;
const GAP = 4;

/** Shared state of one open panel: the working draft and the functions that redraw each row from it. */
interface PanelState {
    draft: FilterDraft;
    sections: readonly FilterSectionSpec[];
    syncs: Array<() => void>;
}

function cloneDraft(draft: FilterDraft): FilterDraft {
    const excludes: Record<string, Set<string>> = {};
    for (const [id, set] of Object.entries(draft.excludes)) excludes[id] = new Set(set);
    return { excludes, exclusives: new Set(draft.exclusives), favoritesOnly: draft.favoritesOnly };
}

function draftSection(draft: FilterDraft, spec: FilterSectionSpec): DraftSection {
    draft.excludes[spec.id] ??= new Set();
    return { opts: spec.options.map((o) => o.value), excludeSet: draft.excludes[spec.id] ?? new Set() };
}

function allDraftSections(state: PanelState): DraftSection[] {
    return state.sections.map((s) => draftSection(state.draft, s));
}

function syncAll(state: PanelState): void {
    for (const sync of state.syncs) sync();
}

/** A label with a checkbox; `get` fills it on every sync, `set` receives the user's change. */
function renderCheckRow(parent: HTMLElement, state: PanelState, text: string, get: () => boolean, set: (on: boolean) => void): void {
    const row = parent.createEl("label", { cls: "hoard-filter-panel__row" });
    const cb = row.createEl("input", { attr: { type: "checkbox" } });
    row.createSpan({ text });
    cb.addEventListener("change", () => {
        set(cb.checked);
        syncAll(state);
    });
    state.syncs.push(() => {
        cb.checked = get();
    });
    cb.checked = get();
}

function resetGlobals(state: PanelState): void {
    state.draft.favoritesOnly = false;
    state.draft.exclusives.clear();
}

function renderTopRow(panel: HTMLElement, state: PanelState, opts: FilterPanelOptions, onPreset: () => void): void {
    const { texts } = opts;
    const row = panel.createDiv({ cls: "hoard-filter-panel__top" });
    const add = (text: string, onClick: () => void): void => {
        row.createEl("button", { text, attr: { type: "button" } }).addEventListener("click", onClick);
    };
    add(texts.selectAll, () => {
        includeAllOptions(allDraftSections(state));
        resetGlobals(state);
        syncAll(state);
    });
    add(texts.deselectAll, () => {
        excludeAllOptions(allDraftSections(state));
        resetGlobals(state);
        syncAll(state);
    });
    add(opts.hasPreset ? texts.delete : texts.save, onPreset);
}

function renderOptionRow(content: HTMLElement, state: PanelState, spec: FilterSectionSpec, option: FilterOption): void {
    const excludes = (): Set<string> => draftSection(state.draft, spec).excludeSet;
    renderCheckRow(
        content,
        state,
        option.label,
        () => !excludes().has(option.value),
        (on) => {
            if (on) excludes().delete(option.value);
            else excludes().add(option.value);
            if (spec.exclusive) state.draft.exclusives.delete(spec.exclusive.id);
        },
    );
}

function renderExclusiveRow(content: HTMLElement, state: PanelState, spec: FilterSectionSpec, exclusive: { id: string; label: string }): void {
    renderCheckRow(
        content,
        state,
        exclusive.label,
        () => state.draft.exclusives.has(exclusive.id),
        (on) => {
            if (!on) {
                state.draft.exclusives.delete(exclusive.id);
                return;
            }
            includeAllOptions([draftSection(state.draft, spec)]);
            state.draft.exclusives.add(exclusive.id);
        },
    );
}

function renderSection(panel: HTMLElement, state: PanelState, spec: FilterSectionSpec, texts: FilterPanelTexts): void {
    const sectionEl = panel.createDiv({ cls: "hoard-filter-panel__section" });
    const head = sectionEl.createDiv({ cls: "hoard-filter-panel__section-header" });
    head.createSpan({ text: spec.label });
    const chevron = head.createSpan({ cls: "hoard-filter-panel__chevron", text: "▼" });
    const content = sectionEl.createDiv({ cls: "hoard-filter-panel__section-content hoard-filter-panel__section-content--collapsed" });
    head.addEventListener("click", () => {
        const collapsed = !content.classList.contains("hoard-filter-panel__section-content--collapsed");
        content.toggleClass("hoard-filter-panel__section-content--collapsed", collapsed);
        chevron.textContent = collapsed ? "▼" : "▲";
    });

    renderCheckRow(
        content,
        state,
        `◆ ${texts.all}`,
        () => isSectionAllIncluded(draftSection(state.draft, spec)),
        () => {
            toggleSectionAll(draftSection(state.draft, spec));
            if (spec.exclusive) state.draft.exclusives.delete(spec.exclusive.id);
        },
    );
    if (spec.exclusive) renderExclusiveRow(content, state, spec, spec.exclusive);
    for (const option of spec.options) renderOptionRow(content, state, spec, option);
}

/** Left edge that keeps a panel of `width` inside the viewport, as close to the anchor's left as possible. */
function clampLeft(left: number, width: number, viewport: number): number {
    return Math.max(MARGIN, Math.min(left, viewport - width - MARGIN));
}

function place(panel: HTMLElement, anchor: HTMLElement): void {
    const rect = anchor.getBoundingClientRect();
    const view = anchor.ownerDocument.defaultView ?? window;
    const left = clampLeft(rect.left, panel.getBoundingClientRect().width, view.innerWidth);
    panel.setCssProps({ "--hoard-filter-panel-top": `${rect.bottom + GAP}px`, "--hoard-filter-panel-left": `${left}px` });
}

let openPanel: { close(): void } | null = null;

/**
 * Opens the filter popover under `anchor`. Nothing leaves the panel before Apply or Save; a mousedown outside
 * closes it without applying. Opening a panel closes the one still open. The panel knows no Type: sections,
 * texts and the draft come from the caller.
 */
export function openFilterPanel(anchor: HTMLElement, opts: FilterPanelOptions): { close(): void } {
    openPanel?.close();
    const doc = anchor.ownerDocument;
    const panel = doc.body.createDiv({ cls: "hoard-filter-panel" });
    const state: PanelState = { draft: cloneDraft(opts.draft), sections: opts.sections, syncs: [] };

    let timer = 0;
    const onOutside = (evt: MouseEvent): void => {
        if (isInside(panel, evt.target)) return;
        handle.close();
    };
    const handle = {
        close: (): void => {
            window.clearTimeout(timer);
            doc.removeEventListener("mousedown", onOutside);
            panel.remove();
            if (openPanel === handle) openPanel = null;
        },
    };

    renderTopRow(panel, state, opts, () => {
        if (opts.hasPreset) opts.onDeletePreset();
        else opts.onSavePreset(cloneDraft(state.draft));
        handle.close();
    });
    renderCheckRow(
        panel,
        state,
        `♥ ${opts.texts.favorites}`,
        () => state.draft.favoritesOnly,
        (on) => {
            state.draft.favoritesOnly = on;
        },
    );
    for (const spec of opts.sections) renderSection(panel, state, spec, opts.texts);
    panel.createEl("button", { cls: "mod-cta hoard-filter-panel__apply", text: opts.texts.apply, attr: { type: "button" } }).addEventListener("click", () => {
        opts.onApply(cloneDraft(state.draft));
        handle.close();
    });

    place(panel, anchor);
    // the mousedown that opened the panel is still on its way
    timer = window.setTimeout(() => doc.addEventListener("mousedown", onOutside), 0);
    openPanel = handle;
    return handle;
}
