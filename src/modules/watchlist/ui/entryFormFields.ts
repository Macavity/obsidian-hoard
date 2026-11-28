// What the edit form and the add form of the watchlist share: the Type choice, the Category and the Platform fields.

import { chipsField } from "../../../design-system/ChipsInput";
import type { ChoiceOption } from "../../../design-system/FormRows";
import { NEUTRAL_COLOR } from "../../../shared/domain/color";
import { t } from "../../../shared/i18n";
import { labelFor } from "../../../shared/i18n/labels";
import type { ReadonlySettings } from "../../settings/exports";
import { WATCH_TYPES, type WatchType } from "../domain/model";

/** Movie, Series, Anime in the UI language. */
export const typeOptions = (): ChoiceOption[] => WATCH_TYPES.map((value) => ({ value, label: labelFor("type", value) }));

/** The Type a select value names, or undefined for the empty prompt. */
export const typeOf = (value: string): WatchType | undefined => WATCH_TYPES.find((type) => type === value);

/** The Platform chips: only the platforms of the settings (plus the entry's current values) can be picked, in their colour. */
export function platformField(form: HTMLElement, opts: { values: readonly string[]; platforms: ReadonlySettings["watchPlatforms"]; onChange: (values: string[]) => void }): void {
    const colors = new Map(opts.platforms.map((p) => [p.name.toLowerCase(), p.color]));
    chipsField(form, {
        label: t("form.platform"),
        values: opts.values,
        suggestions: () => [...new Set([...opts.platforms.map((p) => p.name), ...opts.values])],
        restrict: true,
        emptyHint: t("form.platformEmptyHint"),
        colorOf: (value) => colors.get(value.toLowerCase()) ?? NEUTRAL_COLOR,
        onChange: opts.onChange,
    });
}

/** The Category chips: free text, suggestions from the names in use. */
export function categoryField(form: HTMLElement, opts: { values: readonly string[]; suggestions: () => readonly string[]; onChange: (values: string[]) => void }): void {
    chipsField(form, { label: t("form.category"), values: opts.values, suggestions: opts.suggestions, placeholder: t("form.categoryPlaceholder"), onChange: opts.onChange });
}
