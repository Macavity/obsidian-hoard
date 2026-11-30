// Rows of a form in a dialog: Obsidian's setting rows with the standard controls, plus the form's own classes
// (FormRows.css), so the rows stack on the phone. The rows know no Type: labels and values come from the caller.

import { DropdownComponent, Setting, TextAreaComponent, TextComponent, ToggleComponent } from "obsidian";
import { t } from "../shared/i18n";

export interface RowOptions {
    /** Already translated. */
    label: string;
    /** Help text under the label. */
    desc?: string;
    /** Label above the control at full width, whatever the device. */
    stacked?: boolean;
}

/** A labelled row; a custom control (date picker, stars) goes into its `controlEl`. */
export function formRow(host: HTMLElement, opts: RowOptions): Setting {
    const row = new Setting(host).setName(opts.label);
    if (opts.desc) row.setDesc(opts.desc);
    row.settingEl.addClass("hoard-form__row");
    if (opts.stacked) row.settingEl.addClass("hoard-form__row--stacked");
    row.controlEl.addClass("hoard-form__control");
    return row;
}

export interface TextFieldOptions extends RowOptions {
    value: string;
    placeholder?: string;
    /** "url" asks for the url keyboard. */
    inputType?: "text" | "url";
    onInput: (value: string) => void;
}

export function textField(host: HTMLElement, opts: TextFieldOptions): HTMLInputElement {
    const text = new TextComponent(formRow(host, opts).controlEl).setValue(opts.value).onChange(opts.onInput);
    if (opts.placeholder !== undefined) text.setPlaceholder(opts.placeholder);
    // a url field keeps Obsidian's text field look; the keyboard still offers the url layout
    if (opts.inputType === "url") text.inputEl.setAttribute("inputmode", "url");
    return labelled(text.inputEl, opts.label, "text");
}

export interface NumberFieldOptions extends RowOptions {
    value: number;
    placeholder?: string;
    onInput: (value: number) => void;
}

/** A whole number from 0; text that is no number, or a negative one, reads as 0. */
export function numberField(host: HTMLElement, opts: NumberFieldOptions): HTMLInputElement {
    const text = new TextComponent(formRow(host, opts).controlEl)
        .setValue(String(opts.value))
        .onChange((v) => opts.onInput(Math.max(0, parseInt(v, 10) || 0)));
    if (opts.placeholder !== undefined) text.setPlaceholder(opts.placeholder);
    const input = labelled(text.inputEl, opts.label, "number");
    input.min = "0";
    return input;
}

export interface ToggleFieldOptions extends RowOptions {
    value: boolean;
    /** Called on the user's click only, never by `set`. */
    onChange: (on: boolean) => void;
}

export interface ToggleFieldHandle {
    get(): boolean;
    /** Changes the toggle without calling `onChange` (a rule of the form, not the user). */
    set(on: boolean): void;
    row: HTMLElement;
}

/** An on/off row. */
export function toggleField(host: HTMLElement, opts: ToggleFieldOptions): ToggleFieldHandle {
    const row = formRow(host, opts);
    let quiet = false;
    const toggle = new ToggleComponent(row.controlEl).setValue(opts.value).onChange((on) => {
        if (!quiet) opts.onChange(on);
    });
    toggle.toggleEl.setAttribute("aria-label", opts.label);
    return {
        get: () => toggle.getValue(),
        set: (on) => {
            quiet = true;
            toggle.setValue(on);
            quiet = false;
        },
        row: row.settingEl,
    };
}

export interface RuleToggleFieldHandle extends ToggleFieldHandle {
    /**
     * Feeds the form's rule: switches the toggle on while `holds`, and back off when the rule passes and the on was the
     * rule's own. An off the user chose while the rule held stays until the rule passed and holds again.
     */
    follow(holds: boolean): void;
}

/** A toggle a form rule can switch; `onChange` gets every new state, set by the user or by the rule. */
export function ruleToggleField(host: HTMLElement, opts: ToggleFieldOptions): RuleToggleFieldHandle {
    let holding = false;
    // the current on came from the rule, not from the user or the stored value
    let auto = false;
    // the user switched the toggle off while the rule held
    let refused = false;
    const handle = toggleField(host, {
        ...opts,
        onChange: (on) => {
            auto = false;
            refused = !on && holding;
            opts.onChange(on);
        },
    });
    const switchTo = (on: boolean): void => {
        handle.set(on);
        opts.onChange(on);
    };
    return {
        ...handle,
        follow: (holds) => {
            holding = holds;
            if (holds && !refused && !handle.get()) {
                auto = true;
                switchTo(true);
            } else if (!holds) {
                refused = false;
                if (auto) {
                    auto = false;
                    switchTo(false);
                }
            }
        },
    };
}

export interface ChoiceOption {
    value: string;
    /** Already translated. */
    label: string;
}

export interface ChoiceFieldOptions extends RowOptions {
    options: readonly ChoiceOption[];
    value: string;
    /** Text of an empty first option, shown while nothing is chosen. */
    prompt?: string;
    onChange: (value: string) => void;
}

export function choiceField(host: HTMLElement, opts: ChoiceFieldOptions): HTMLSelectElement {
    const dropdown = new DropdownComponent(formRow(host, opts).controlEl);
    if (opts.prompt !== undefined) dropdown.addOption("", opts.prompt);
    for (const o of opts.options) dropdown.addOption(o.value, o.label);
    dropdown.setValue(opts.value).onChange(opts.onChange);
    dropdown.selectEl.setAttribute("aria-label", opts.label);
    dropdown.selectEl.addClass("hoard-form__input");
    return dropdown.selectEl;
}

export interface TextAreaFieldOptions extends RowOptions {
    value: string;
    rows: number;
    placeholder?: string;
    onInput: (value: string) => void;
}

/** A multi-line text in a stacked row. */
export function textAreaField(host: HTMLElement, opts: TextAreaFieldOptions): HTMLTextAreaElement {
    const area = new TextAreaComponent(formRow(host, { ...opts, stacked: true }).controlEl).setValue(opts.value).onChange(opts.onInput);
    if (opts.placeholder !== undefined) area.setPlaceholder(opts.placeholder);
    const el = area.inputEl;
    el.setAttribute("rows", String(opts.rows));
    el.addClass("hoard-form__textarea");
    el.setAttribute("aria-label", opts.label);
    return el;
}

export interface FormButtonsOptions {
    /** Already translated. */
    submitLabel: string;
    onSubmit: () => void;
    /** Adds Cancel before the call to action. */
    onCancel?: () => void;
}

/** Obsidian's button row of a dialog: Cancel (when wanted), then the call to action, which is returned. */
export function formButtons(host: HTMLElement, opts: FormButtonsOptions): HTMLButtonElement {
    const row = host.createDiv({ cls: "modal-button-container" });
    const onCancel = opts.onCancel;
    if (onCancel) row.createEl("button", { text: t("common.cancel"), attr: { type: "button" } }).addEventListener("click", () => onCancel());
    const submit = row.createEl("button", { cls: "mod-cta", text: opts.submitLabel, attr: { type: "button" } });
    submit.addEventListener("click", () => opts.onSubmit());
    return submit;
}

/** Disables `button` while `task` runs, so a second click cannot start a second save. */
export async function runWhileBusy(button: HTMLButtonElement, task: () => Promise<void>): Promise<void> {
    button.disabled = true;
    try {
        await task();
    } finally {
        button.disabled = false;
    }
}

function labelled(input: HTMLInputElement, label: string, type: string): HTMLInputElement {
    input.type = type;
    input.setAttribute("aria-label", label);
    input.addClass("hoard-form__input");
    return input;
}
