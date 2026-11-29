// The "keep seasons as they are" toggle of the edit and add forms: Hoard switches it on when the user visibly deviates from the source.

import { type ToggleFieldHandle, toggleField } from "../../../design-system/FormRows";
import { t } from "../../../shared/i18n";

export interface SeasonsLockField {
    handle: ToggleFieldHandle;
    /** Feeds the live rule: switches the toggle on while `deviates`, unless the user switched it off during this deviation. */
    follow(deviates: boolean): void;
}

/** `onChange` gets every new state, set by the user or by the live rule. */
export function seasonsLockField(host: HTMLElement, value: boolean, onChange: (on: boolean) => void): SeasonsLockField {
    let deviating = false;
    // set when the user switched the toggle off while deviating; cleared when the deviation goes away
    let refused = false;
    const handle = toggleField(host, {
        label: t("edit.seasonsLocked"),
        desc: t("edit.seasonsLockedHelp"),
        value,
        onChange: (on) => {
            refused = !on && deviating;
            onChange(on);
        },
    });
    return {
        handle,
        follow: (deviates) => {
            deviating = deviates;
            if (!deviates) refused = false;
            else if (!refused && !handle.get()) {
                handle.set(true);
                onChange(true);
            }
        },
    };
}
