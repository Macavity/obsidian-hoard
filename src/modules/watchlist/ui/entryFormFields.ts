// What the edit form and the add form of the watchlist share: the Type choice, the Category and the Platform fields.

import { chipsField } from "../../../design-system/ChipsInput";
import type { ChoiceOption } from "../../../design-system/FormRows";
import { t } from "../../../shared/i18n";
import { labelFor } from "../../../shared/i18n/labels";
import { WATCH_TYPES, type WatchType } from "../domain/model";

/** Movie, Series, Anime in the UI language. */
export const typeOptions = (): ChoiceOption[] => WATCH_TYPES.map((value) => ({ value, label: labelFor("type", value) }));

/** The Type a select value names, or undefined for the empty prompt. */
export const typeOf = (value: string): WatchType | undefined => WATCH_TYPES.find((type) => type === value);

/** The Category chips: free text, suggestions from the names in use. */
export function categoryField(form: HTMLElement, opts: { values: readonly string[]; suggestions: () => readonly string[]; onChange: (values: string[]) => void }): void {
    chipsField(form, { label: t("form.category"), values: opts.values, suggestions: opts.suggestions, placeholder: t("form.categoryPlaceholder"), onChange: opts.onChange });
}
