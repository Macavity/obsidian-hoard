// A progress counter of a detail view: −1, +1 and a field for the count read, and a plain field for the total. Knows
// no unit: the owner hands in the texts and the names of the controls (chapters, pages, …).

import { setTooltip } from "obsidian";

export interface CounterTexts {
    /** Label of the read field. */
    read: string;
    minus: string;
    plus: string;
    /** Label of the total field and its row. */
    total: string;
    /** Placeholder of the empty total field. */
    totalHint: string;
}

/** The `data-action` of the buttons and the `data-field` of the fields. */
export interface CounterNames {
    minus: string;
    plus: string;
    read: string;
    total: string;
}

export interface CounterOptions {
    /** The count read and the total (0 = unknown) as shown now; read on every repaint. */
    read: () => number;
    total: () => number;
    onRead: (n: number) => void;
    onTotal: (n: number) => void;
    texts: CounterTexts;
    names: CounterNames;
    /** True: −1 is off at 0, +1 at a known total. */
    bounded?: boolean;
}

export interface Counter {
    /** Repaints the fields (and buttons) from `read()` and `total()`; a field the user is typing in keeps its text. */
    refresh(): void;
}

/** A whole number from 0 for the field's text; undefined for anything else. An empty field is `empty`. */
function parseCount(text: string, empty: number | undefined): number | undefined {
    const trimmed = text.trim();
    if (trimmed === "") return empty;
    const n = Number(trimmed);
    return Number.isInteger(n) && n >= 0 ? n : undefined;
}

function stepButton(host: HTMLElement, action: string, text: string, label: string, onClick: () => void): HTMLButtonElement {
    const button = host.createEl("button", { cls: "hoard-counter__step", text, attr: { "type": "button", "data-action": action, "aria-label": label } });
    setTooltip(button, label);
    button.addEventListener("click", onClick);
    return button;
}

/** A number field that reports a whole number on commit and goes back to the shown value for anything else; an emptied field reports `empty`, or goes back without one. */
function countField(host: HTMLElement, name: string, label: string, report: (n: number) => void, shown: () => string, empty?: number): HTMLInputElement {
    const input = host.createEl("input", {
        cls: "hoard-counter__field",
        attr: { "type": "text", "inputmode": "numeric", "data-field": name, "aria-label": label },
    });
    input.addEventListener("change", () => {
        const n = parseCount(input.value, empty);
        if (n === undefined) input.value = shown();
        else report(n);
    });
    return input;
}

/** Renders the counter into `host` and shows `read()` and `total()`. */
export function mountCounter(host: HTMLElement, opts: CounterOptions): Counter {
    const { texts, names } = opts;
    const row = host.createDiv({ cls: "hoard-counter" });
    const readText = (): string => String(opts.read());
    const totalText = (): string => (opts.total() > 0 ? String(opts.total()) : "");
    const minus = stepButton(row, names.minus, "−", texts.minus, () => opts.onRead(opts.read() - 1));
    const read = countField(row, names.read, texts.read, opts.onRead, readText);
    const plus = stepButton(row, names.plus, "+", texts.plus, () => opts.onRead(opts.read() + 1));
    const totalRow = host.createDiv({ cls: "hoard-counter__total" });
    totalRow.createSpan({ cls: "hoard-detail__label", text: texts.total });
    const total = countField(totalRow, names.total, texts.total, opts.onTotal, totalText, 0);
    total.setAttribute("placeholder", texts.totalHint);
    const paint = (input: HTMLInputElement, text: string): void => {
        if (input !== input.ownerDocument.activeElement) input.value = text;
    };
    const refresh = (): void => {
        paint(read, readText());
        paint(total, totalText());
        if (!opts.bounded) return;
        minus.disabled = opts.read() <= 0;
        plus.disabled = opts.total() > 0 && opts.read() >= opts.total();
    };
    refresh();
    return { refresh };
}
