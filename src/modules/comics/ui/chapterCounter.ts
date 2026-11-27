// The chapter counter of the detail view: −1, +1 and a field for the chapters read, and a plain field for the total.

import { setTooltip } from "obsidian";
import { t } from "../../../shared/i18n";

export interface ChapterCounterOptions {
    /** Chapters read and the total (0 = unknown) as shown now; read on every repaint. */
    read: () => number;
    total: () => number;
    onRead: (n: number) => void;
    onTotal: (n: number) => void;
}

export interface ChapterCounter {
    /** Repaints the fields from `read()` and `total()`; a field the user is typing in keeps its text. */
    refresh(): void;
}

/** A whole number from 0 for the field's text; undefined for anything else. An empty field is `empty`. */
function parseCount(text: string, empty: number | undefined): number | undefined {
    const trimmed = text.trim();
    if (trimmed === "") return empty;
    const n = Number(trimmed);
    return Number.isInteger(n) && n >= 0 ? n : undefined;
}

function stepButton(host: HTMLElement, action: string, text: string, label: string, onClick: () => void): void {
    const button = host.createEl("button", { cls: "hoard-chapters__step", text, attr: { "type": "button", "data-action": action, "aria-label": label } });
    setTooltip(button, label);
    button.addEventListener("click", onClick);
}

/** A number field that reports a changed whole number on commit and goes back to the shown value for anything else; an emptied field reports `empty`, or goes back without one. */
function countField(host: HTMLElement, name: string, label: string, report: (n: number) => void, shown: () => string, empty?: number): HTMLInputElement {
    const input = host.createEl("input", {
        cls: "hoard-chapters__field",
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
export function renderChapterCounter(host: HTMLElement, opts: ChapterCounterOptions): ChapterCounter {
    const row = host.createDiv({ cls: "hoard-chapters" });
    const readText = (): string => String(opts.read());
    const totalText = (): string => (opts.total() > 0 ? String(opts.total()) : "");
    stepButton(row, "chapter-minus", "−", t("comics.detail.chapters.minus"), () => opts.onRead(opts.read() - 1));
    const read = countField(row, "chapters-read", t("comics.detail.chapters.label"), opts.onRead, readText);
    stepButton(row, "chapter-plus", "+", t("comics.detail.chapters.plus"), () => opts.onRead(opts.read() + 1));
    const totalRow = host.createDiv({ cls: "hoard-chapters__total" });
    totalRow.createSpan({ cls: "hoard-detail__label", text: t("comics.detail.chapters.total") });
    const total = countField(totalRow, "total-chapters", t("comics.detail.chapters.total"), opts.onTotal, totalText, 0);
    total.setAttribute("placeholder", t("comics.detail.chapters.totalHint"));
    const paint = (input: HTMLInputElement, text: string): void => {
        if (input !== input.ownerDocument.activeElement) input.value = text;
    };
    const refresh = (): void => {
        paint(read, readText());
        paint(total, totalText());
    };
    refresh();
    return { refresh };
}
