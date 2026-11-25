// What the edit form and the add form share: the form root, the Type choice and the duplicate check before a save.

import { DuplicateGuard } from "../../../design-system/DuplicateGuard";
import { type ChoiceOption, formButtons, runWhileBusy } from "../../../design-system/FormRows";
import { labelFor } from "../../../shared/i18n/labels";
import { WATCH_TYPES, type WatchType } from "../domain/model";

/** A mounted form; `destroy` closes what it opened outside its host and empties the host. */
export interface FormHandle {
    destroy(): void;
}

/** Movie, Series, Anime in the UI language. */
export const typeOptions = (): ChoiceOption[] => WATCH_TYPES.map((value) => ({ value, label: labelFor("type", value) }));

/** The Type a select value names, or undefined for the empty prompt. */
export const typeOf = (value: string): WatchType | undefined => WATCH_TYPES.find((type) => type === value);

/** The root of a form in `host`; on the phone its rows stack (src/design-system/FormRows.css). */
export function formRoot(host: HTMLElement, phone: boolean): HTMLElement {
    return host.createDiv({ cls: phone ? "hoard-form hoard-form--phone" : "hoard-form" });
}

export interface SubmitOptions {
    /** Already translated. */
    submitLabel: string;
    /** Runs on submit; a second click is ignored until it is done. */
    save: (guard: DuplicateGuard, again: () => void) => Promise<void>;
    onCancel?: () => void;
}

/**
 * The warning slot for a taken name and the button row below the fields. `save` gets the guard and a function that
 * submits again (Continue). Returns the guard, so a changed name can withdraw the warning.
 */
export function submitSection(form: HTMLElement, opts: SubmitOptions): DuplicateGuard {
    const guard = new DuplicateGuard(form.createDiv({ cls: "hoard-form__warning" }));
    const again = (): void => {
        runWhileBusy(submit, () => opts.save(guard, again)).catch((e: unknown) => console.error("[Hoard] could not save the entry", e));
    };
    const submit = formButtons(form, { submitLabel: opts.submitLabel, onSubmit: again, ...(opts.onCancel ? { onCancel: opts.onCancel } : {}) });
    return guard;
}
