// ChipsInput: free-text values as chips in a form row, with suggestions from values used elsewhere. It knows no
// domain: label, values and suggestions come from the caller.

import { setIcon } from "obsidian";
import { t } from "../shared/i18n";
import { formRow } from "./FormRows";

export interface ChipsFieldOptions {
    /** Already translated; also the accessible name of the text field. */
    label: string;
    values: readonly string[];
    /** Read each time the list opens, so it follows the caller's data. */
    suggestions: () => readonly string[];
    placeholder?: string;
    /** Only a suggestion (typed as its value or its label) can be added, in its stored spelling; other text is discarded. */
    restrict?: boolean;
    /** How a value is shown (chips, suggestions); values stay as stored. Typed text and the suggestion filter match value or label. */
    labelOf?: (value: string) => string;
    /** A chip's colour; none draws it in the neutral chip look. */
    colorOf?: (value: string) => string | undefined;
    onChange(values: string[]): void;
}

export interface ChipsHandle {
    destroy(): void;
}

const MAX_SUGGESTIONS = 8;
const ADD_KEYS = new Set(["Enter", ","]);

const sameName = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/**
 * A row with the values as removable chips and a text field: Enter, a comma or leaving the field adds the typed text
 * (trimmed, once ignoring case), so text typed right before a click on "Save" is not lost. With `restrict`, only a suggestion
 * (by value or label) is taken, in its stored spelling; any other text is discarded. Backspace in the empty field removes the last chip.
 * While the field has focus, unchosen suggestions whose value or label contains the typed text are listed; a pick adds one.
 */
export function chipsField(host: HTMLElement, opts: ChipsFieldOptions): ChipsHandle {
    const values = [...opts.values];
    const row = formRow(host, { label: opts.label });
    const box = row.controlEl.createDiv({ cls: "hoard-chips" });
    const list = box.createDiv({ cls: "hoard-chips__list" });
    const input = box.createEl("input", { cls: "hoard-chips__input", attr: { type: "text", "aria-label": opts.label } });
    if (opts.placeholder !== undefined) input.placeholder = opts.placeholder;
    const labelOf = (value: string): string => opts.labelOf?.(value) ?? value;
    const menu = box.createDiv({ cls: "hoard-chips__suggestions" });
    let open = false;

    const changed = (): void => {
        renderChips();
        renderMenu();
        opts.onChange([...values]);
    };
    const add = (raw: string): void => {
        const typed = raw.trim();
        input.value = "";
        const name = opts.restrict ? opts.suggestions().find((s) => sameName(s, typed) || sameName(labelOf(s), typed)) : typed;
        if (!name || values.some((v) => sameName(v, name))) {
            renderMenu();
            return;
        }
        values.push(name);
        changed();
    };
    const removeAt = (index: number): void => {
        values.splice(index, 1);
        changed();
    };
    const renderChips = (): void => {
        list.empty();
        values.forEach((value, index) => {
            const chip = list.createSpan({ cls: "hoard-chips__chip" });
            const color = opts.colorOf?.(value);
            if (color) chip.setCssProps({ "--hoard-chip-color": color });
            chip.createSpan({ cls: "hoard-chips__chip-text", text: labelOf(value) });
            const remove = chip.createEl("button", { cls: "hoard-chips__remove clickable-icon", attr: { type: "button", "aria-label": t("common.removeItem", { name: labelOf(value) }) } });
            setIcon(remove, "x");
            // keeps the focus in the field: a blur would add the typed text and rebuild the chips before the click lands
            remove.addEventListener("mousedown", (e) => e.preventDefault());
            remove.addEventListener("click", () => removeAt(index));
        });
    };
    const renderMenu = (): void => {
        menu.empty();
        if (!open) return;
        const typed = input.value.trim().toLowerCase();
        const offered = opts
            .suggestions()
            .filter((s) => !values.some((v) => sameName(v, s)) && (s.toLowerCase().includes(typed) || labelOf(s).toLowerCase().includes(typed)))
            .slice(0, MAX_SUGGESTIONS);
        for (const suggestion of offered) {
            const item = menu.createEl("button", { cls: "hoard-chips__suggestion", text: labelOf(suggestion), attr: { type: "button" } });
            // mousedown, not click: it runs before the field loses focus and closes the list
            item.addEventListener("mousedown", (e) => {
                e.preventDefault();
                add(suggestion);
            });
        }
    };
    const setOpen = (value: boolean): void => {
        open = value;
        renderMenu();
    };

    input.addEventListener("focus", () => setOpen(true));
    input.addEventListener("blur", () => {
        if (input.value.trim()) add(input.value);
        setOpen(false);
    });
    input.addEventListener("input", renderMenu);
    input.addEventListener("keydown", (e) => {
        // Enter that confirms an IME composition belongs to the composition
        if (e.isComposing) return;
        if (ADD_KEYS.has(e.key)) {
            e.preventDefault();
            add(input.value);
        } else if (e.key === "Backspace" && input.value === "" && values.length > 0) {
            removeAt(values.length - 1);
        }
    });
    renderChips();
    return { destroy: () => row.settingEl.remove() };
}
