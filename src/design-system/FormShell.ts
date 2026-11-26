// What every entry form shares: the form root, the button row with the duplicate check before a save, and the handle
// of a mounted form. Knows no Type: labels and the question to ask come from the caller.

import { DuplicateGuard } from "./DuplicateGuard";
import { formButtons, runWhileBusy } from "./FormRows";

/** A mounted form; `destroy` closes what it opened outside its host and empties the host. */
export interface FormHandle {
    destroy(): void;
}

/** The root of a form in `host`; on the phone its rows stack (FormRows.css). */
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
