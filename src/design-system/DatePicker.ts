import { type DateFormat, formatDate, parseDate, parseReleaseDate, toIsoDate } from "../shared/domain/date";
import { t, type TranslationKey } from "../shared/i18n";
import { createIconButton } from "./IconButton";
import { isInside } from "./isInside";

export interface DatePickerOptions {
    /** `YYYY-MM-DD`, '' for none; anything else (old free text) is shown as written and selects no day. */
    value: string;
    format: DateFormat;
    /** Also accepts year-first input (`YYYY-MM-DD`), whatever the format: for release dates. */
    lenient?: boolean;
    /** Extra classes of the input, space separated. */
    cls?: string;
    /** Already translated; the field's accessible name. */
    label: string;
    /** The committed date as `YYYY-MM-DD`, '' when cleared; never called for text that is no date. */
    onChange(iso: string): void;
}

export interface DatePickerHandle {
    readonly inputEl: HTMLInputElement;
    /** Shows `iso` (a value saved elsewhere) without calling `onChange`; nothing when it is the committed value. */
    setValue(iso: string): void;
    /** Closes the calendar; call when the field goes away. */
    destroy(): void;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MARGIN = 8;

const MASK: Record<DateFormat, TranslationKey> = {
    european: "misc.datePicker.mask.european",
    american: "misc.datePicker.mask.american",
    iso: "misc.datePicker.mask.iso",
};

const MONTHS: readonly TranslationKey[] = [
    "misc.datePicker.months.january", "misc.datePicker.months.february", "misc.datePicker.months.march",
    "misc.datePicker.months.april", "misc.datePicker.months.may", "misc.datePicker.months.june",
    "misc.datePicker.months.july", "misc.datePicker.months.august", "misc.datePicker.months.september",
    "misc.datePicker.months.october", "misc.datePicker.months.november", "misc.datePicker.months.december",
];

const WEEKDAYS_MONDAY: readonly TranslationKey[] = [
    "misc.datePicker.weekdays.mon", "misc.datePicker.weekdays.tue", "misc.datePicker.weekdays.wed",
    "misc.datePicker.weekdays.thu", "misc.datePicker.weekdays.fri", "misc.datePicker.weekdays.sat",
    "misc.datePicker.weekdays.sun",
];

/** Only the American format starts its weeks on Sunday. */
const weekdays = (format: DateFormat): readonly TranslationKey[] =>
    format === "american" ? [WEEKDAYS_MONDAY[6] ?? "misc.datePicker.weekdays.sun", ...WEEKDAYS_MONDAY.slice(0, 6)] : WEEKDAYS_MONDAY;

const isoOf = (year: number, month: number, day: number): string =>
    `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

/** The month the calendar shows, 0-based. */
interface View {
    year: number;
    month: number;
}

/** Steps the view by `delta` months, across year ends. */
function stepMonth(view: View, delta: number): void {
    const total = view.year * 12 + view.month + delta;
    view.year = Math.floor(total / 12);
    view.month = total - view.year * 12;
}

/** Places the panel below the field, above it when there is no room below, inside the field's window horizontally. */
function place(panel: HTMLElement, input: HTMLElement): void {
    const view = input.ownerDocument.defaultView ?? window;
    const rect = input.getBoundingClientRect();
    const height = panel.offsetHeight || 300;
    const width = panel.offsetWidth || 260;
    const below = rect.bottom + 4;
    const above = rect.top - 4 - height;
    const top = below + height > view.innerHeight - MARGIN && above > MARGIN ? above : below;
    const left = Math.max(MARGIN, Math.min(rect.left, view.innerWidth - width - MARGIN));
    panel.setCssProps({ "--hoard-date-picker-top": `${top}px`, "--hoard-date-picker-left": `${left}px` });
}

/** A button that acts without letting the click reach the document (which would close the panel). */
function onPress(el: HTMLElement, action: () => void): void {
    el.addEventListener("click", (evt) => {
        evt.stopPropagation();
        action();
    });
}

interface CalendarCallbacks {
    pick(iso: string): void;
    redraw(): void;
}

function renderHead(body: HTMLElement, view: View, cb: CalendarCallbacks): void {
    const head = body.createDiv({ cls: "hoard-date-picker__head" });
    const prev = createIconButton(head, { icon: "chevron-left", label: t("misc.datePicker.previousMonth"), cls: "hoard-date-picker__nav" });
    head.createSpan({ cls: "hoard-date-picker__month", text: `${t(MONTHS[view.month] ?? "misc.datePicker.months.january")} ${view.year}` });
    const next = createIconButton(head, { icon: "chevron-right", label: t("misc.datePicker.nextMonth"), cls: "hoard-date-picker__nav" });
    onPress(prev, () => {
        stepMonth(view, -1);
        cb.redraw();
    });
    onPress(next, () => {
        stepMonth(view, 1);
        cb.redraw();
    });
}

function renderDays(body: HTMLElement, view: View, format: DateFormat, selected: string, cb: CalendarCallbacks): void {
    const names = body.createDiv({ cls: "hoard-date-picker__weekdays" });
    for (const key of weekdays(format)) names.createSpan({ text: t(key) });
    const grid = body.createDiv({ cls: "hoard-date-picker__grid" });
    const firstDay = new Date(view.year, view.month, 1).getDay();
    const lead = format === "american" ? firstDay : (firstDay + 6) % 7;
    for (let i = 0; i < lead; i++) grid.createSpan({ cls: "hoard-date-picker__padding" });
    const today = toIsoDate(new Date());
    const days = new Date(view.year, view.month + 1, 0).getDate();
    for (let d = 1; d <= days; d++) {
        const iso = isoOf(view.year, view.month, d);
        const cell = grid.createEl("button", { cls: "hoard-date-picker__day", text: String(d), attr: { type: "button" } });
        cell.toggleClass("is-today", iso === today);
        cell.toggleClass("is-selected", iso === selected);
        onPress(cell, () => cb.pick(iso));
    }
}

function renderFooter(body: HTMLElement, cb: CalendarCallbacks): void {
    const foot = body.createDiv({ cls: "hoard-date-picker__footer" });
    onPress(foot.createEl("button", { text: t("misc.datePicker.today"), attr: { type: "button" } }), () => cb.pick(toIsoDate(new Date())));
    onPress(foot.createEl("button", { text: t("misc.datePicker.clear"), attr: { type: "button" } }), () => cb.pick(""));
}

/**
 * A text field in the date format of the settings with a calendar below it. Typed text is committed on Enter or
 * when the field changes; text that is no date marks the field and keeps the last committed value. The calendar
 * starts weeks on Monday (Sunday in the American format) and has Today and Clear in its footer; a pick commits
 * and closes it, a second click into the field, a click outside or Escape close it without one.
 */
export function createDatePicker(parent: HTMLElement, opts: DatePickerOptions): DatePickerHandle {
    let value = ISO_DATE.test(opts.value) ? opts.value : "";
    const mask = t(MASK[opts.format]);
    const input = parent.createEl("input", {
        cls: opts.cls ? `hoard-date-picker__input ${opts.cls}` : "hoard-date-picker__input",
        attr: { type: "text", placeholder: mask, maxlength: "10", "aria-label": opts.label },
    });
    input.value = value ? formatDate(value, opts.format) : opts.value;
    let panel: HTMLElement | null = null;
    let teardown: (() => void) | null = null;

    const close = (): void => {
        panel?.remove();
        panel = null;
        teardown?.();
        teardown = null;
    };
    const commit = (iso: string): void => {
        value = iso;
        input.value = formatDate(iso, opts.format);
        input.removeClass("hoard-date-picker__input--error");
        input.removeAttribute("title");
        opts.onChange(iso);
    };
    const pick = (iso: string): void => {
        close();
        commit(iso);
    };

    const open = (): void => {
        const base = value || toIsoDate(new Date());
        const view: View = { year: Number(base.slice(0, 4)), month: Number(base.slice(5, 7)) - 1 };
        const el = input.ownerDocument.body.createDiv({ cls: "hoard-date-picker__panel" });
        panel = el;
        const redraw = (): void => {
            el.empty();
            renderHead(el, view, { pick, redraw });
            renderDays(el, view, opts.format, value, { pick, redraw });
            renderFooter(el, { pick, redraw });
        };
        redraw();
        place(el, input);
        teardown = listenWhileOpen(el, input, close);
    };

    input.addEventListener("click", () => (panel ? close() : open()));
    input.addEventListener("change", () => {
        const raw = input.value.trim();
        const parsed = opts.lenient ? parseReleaseDate(raw, opts.format) : parseDate(raw, opts.format);
        if (!raw || parsed) {
            commit(parsed ?? "");
            return;
        }
        input.addClass("hoard-date-picker__input--error");
        input.title = t("misc.datePicker.formatHint", { format: mask });
    });
    input.addEventListener("keydown", (evt) => {
        if (evt.key !== "Enter") return;
        evt.preventDefault();
        close();
        input.dispatchEvent(new Event("change"));
    });

    const setValue = (iso: string): void => {
        if (iso === value) return;
        value = ISO_DATE.test(iso) ? iso : "";
        input.value = value ? formatDate(value, opts.format) : iso;
        input.removeClass("hoard-date-picker__input--error");
        input.removeAttribute("title");
    };

    return { inputEl: input, setValue, destroy: close };
}

/**
 * While the panel is open: a click outside closes it, Escape closes it and returns the focus to the field
 * (the dialog around it stays open), and scrolling or resizing moves it along, or closes it once the field is gone.
 * Returns the function that removes the listeners.
 */
function listenWhileOpen(panel: HTMLElement, input: HTMLInputElement, close: () => void): () => void {
    // the field's own window, which in a popout is not the main window
    const doc = input.ownerDocument;
    const view = doc.defaultView ?? window;
    const onClick = (evt: MouseEvent): void => {
        const target = evt.target;
        if (target === input || isInside(panel, target)) return;
        close();
    };
    const onKey = (evt: KeyboardEvent): void => {
        if (evt.key !== "Escape") return;
        evt.preventDefault();
        evt.stopPropagation();
        close();
        input.focus();
    };
    const onReflow = (): void => {
        if (input.isConnected) place(panel, input);
        else close();
    };
    // the click that opened the panel is still on its way to the document
    const timer = window.setTimeout(() => doc.addEventListener("click", onClick), 0);
    doc.addEventListener("keydown", onKey, true);
    doc.addEventListener("scroll", onReflow, true);
    view.addEventListener("resize", onReflow);
    return () => {
        window.clearTimeout(timer);
        doc.removeEventListener("click", onClick);
        doc.removeEventListener("keydown", onKey, true);
        doc.removeEventListener("scroll", onReflow, true);
        view.removeEventListener("resize", onReflow);
    };
}
