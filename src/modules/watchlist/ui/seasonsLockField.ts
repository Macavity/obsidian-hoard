// The "keep seasons as they are" toggle of the edit and add forms: Hoard switches it on while the user visibly deviates from the source.

import { type RuleToggleFieldHandle, ruleToggleField } from "../../../design-system/FormRows";
import { t } from "../../../shared/i18n";

export type SeasonsLockField = RuleToggleFieldHandle;

/** `onChange` gets every new state, set by the user or by the live rule (`follow`). */
export function seasonsLockField(host: HTMLElement, value: boolean, onChange: (on: boolean) => void): SeasonsLockField {
    return ruleToggleField(host, { label: t("edit.seasonsLocked"), desc: t("edit.seasonsLockedHelp"), value, onChange });
}
