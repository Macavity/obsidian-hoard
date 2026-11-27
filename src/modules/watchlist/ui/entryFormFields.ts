// What the edit form and the add form of the watchlist share: the Type choice.

import type { ChoiceOption } from "../../../design-system/FormRows";
import { labelFor } from "../../../shared/i18n/labels";
import { WATCH_TYPES, type WatchType } from "../domain/model";

/** Movie, Series, Anime in the UI language. */
export const typeOptions = (): ChoiceOption[] => WATCH_TYPES.map((value) => ({ value, label: labelFor("type", value) }));

/** The Type a select value names, or undefined for the empty prompt. */
export const typeOf = (value: string): WatchType | undefined => WATCH_TYPES.find((type) => type === value);
