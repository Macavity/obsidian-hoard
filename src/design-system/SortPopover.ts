import { createIconButton } from "./IconButton";

export type SortDir = "asc" | "desc";
export interface SortKeySpec {
    id: string;
    /** Already translated. */
    label: string;
    /** Direction applied when the key is newly chosen. */
    defaultDir: SortDir;
}
export interface SortChoice {
    key: string;
    dir: SortDir;
    /** null: no second criterion. */
    secondKey: string | null;
    secondDir: SortDir;
}
/** Already translated; `ascending` and `descending` are the direction button's tooltips. */
export interface SortPopoverTexts {
    sortBy: string;
    thenBy: string;
    none: string;
    ascending: string;
    descending: string;
}

const NONE = "";
const MARGIN = 8;
const GAP = 4;

interface Row {
    label: string;
    withNone: boolean;
    key: string | null;
    dir: SortDir;
}

/**
 * The "Sorting" popover: a "Sort by" row and a "Then by" row (with None), each a key select plus a direction
 * button. Any change reports the full new choice and closes the popover; so does a mousedown outside it.
 */
export function openSortPopover(
    anchor: HTMLElement,
    opts: { keys: readonly SortKeySpec[]; choice: SortChoice; texts: SortPopoverTexts; onChange(choice: SortChoice): void },
): { close(): void } {
    const doc = anchor.ownerDocument;
    const panel = doc.body.createDiv({ cls: "hoard-sort-popover" });

    let closed = false;
    const onOutside = (ev: MouseEvent): void => {
        if (!panel.contains(ev.target as Node)) close();
    };
    const close = (): void => {
        if (closed) return;
        closed = true;
        panel.remove();
        doc.removeEventListener("mousedown", onOutside, true);
    };
    const commit = (choice: SortChoice): void => {
        close();
        opts.onChange(choice);
    };

    const { choice, keys, texts } = opts;
    const defaultDir = (id: string): SortDir => keys.find((k) => k.id === id)?.defaultDir ?? "asc";

    const addRow = (row: Row, apply: (key: string | null, dir: SortDir) => SortChoice): void => {
        const el = panel.createDiv({ cls: "hoard-sort-popover__row" });
        el.createSpan({ cls: "hoard-sort-popover__label", text: row.label });
        const select = el.createEl("select", { cls: "dropdown hoard-sort-popover__select" });
        if (row.withNone) select.createEl("option", { text: texts.none, value: NONE });
        for (const k of keys) select.createEl("option", { text: k.label, value: k.id });
        select.value = row.key ?? NONE;
        const btn = createIconButton(el, {
            icon: row.dir === "asc" ? "arrow-up" : "arrow-down",
            label: row.dir === "asc" ? texts.ascending : texts.descending,
            variant: "framed",
        });
        btn.setText(row.dir === "asc" ? "↑" : "↓");
        select.addEventListener("change", () => {
            const key = select.value === NONE ? null : select.value;
            commit(apply(key, key === null ? row.dir : defaultDir(key)));
        });
        btn.addEventListener("click", () => commit(apply(row.key, row.dir === "asc" ? "desc" : "asc")));
    };

    addRow({ label: texts.sortBy, withNone: false, key: choice.key, dir: choice.dir }, (key, dir) => ({ ...choice, key: key ?? choice.key, dir }));
    addRow({ label: texts.thenBy, withNone: true, key: choice.secondKey, dir: choice.secondDir }, (key, dir) => ({ ...choice, secondKey: key, secondDir: dir }));

    // under the anchor, shifted left where the panel would leave the viewport
    const rect = anchor.getBoundingClientRect();
    const maxLeft = Math.max(MARGIN, (doc.defaultView?.innerWidth ?? window.innerWidth) - panel.offsetWidth - MARGIN);
    panel.setCssProps({
        "--hoard-sort-popover-left": `${Math.max(MARGIN, Math.min(rect.left, maxLeft))}px`,
        "--hoard-sort-popover-top": `${rect.bottom + GAP}px`,
    });

    doc.addEventListener("mousedown", onOutside, true);
    return { close };
}
