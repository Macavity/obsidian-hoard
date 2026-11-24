import en from "./en";
import { t, type TranslationKey } from "./index";

export type LabelKind = keyof typeof en.labels;

/**
 * Stored values are English and never change; this is the only place they become display text.
 * Unknown (user-defined) values are returned unchanged; '' (no priority) stays '' so callers show their own text.
 */
export function labelFor(kind: LabelKind, stored: string): string {
    if (!Object.prototype.hasOwnProperty.call(en.labels[kind], stored)) return stored;
    return t(`labels.${kind}.${stored}` as TranslationKey);
}
