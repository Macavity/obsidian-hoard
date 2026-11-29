// An owner's statuses as the UI offers them: the picks, their labels and the rule a picked status goes through. The
// list tab, the forms and the detail view's pill draw from it, so they offer the same statuses. Knows no Type.

import { NEUTRAL_COLOR } from "../shared/domain/color";
import type { ChoiceOption } from "./FormRows";
import type { PillOption } from "./PillSelect";

export interface StatusVocabulary<E> {
    /** The statuses a user can pick, in order. */
    picks: readonly string[];
    /** Already translated. */
    label(status: string): string;
    /** True for a status the owner knows: a pick, or one it only sets itself (such as "To be released"). */
    knows(status: string): boolean;
    /** The entry with `status` after the owner's rules; unchanged for a status the owner does not know. */
    change(e: E, status: string, now: Date): E;
}

/** The part of a vocabulary that only shows statuses. */
export type StatusLabels = Pick<StatusVocabulary<unknown>, "picks" | "label">;

/** The picks as `{ value, label }`, e.g. for the action bar's status select. */
export function statusPicks(vocabulary: StatusLabels): { value: string; label: string }[] {
    return vocabulary.picks.map((value) => ({ value, label: vocabulary.label(value) }));
}

/** The picks, with `current` added when it is not one, so a status that cannot be picked survives a save. */
export function statusChoices(vocabulary: StatusLabels, current: string): ChoiceOption[] {
    const values = vocabulary.picks.includes(current) ? vocabulary.picks : [...vocabulary.picks, current];
    return values.map((value) => ({ value, label: vocabulary.label(value) }));
}

/** The colour of `status` in `colors`; neutral for a status outside them. */
export function statusColor(status: string, colors: Readonly<Record<string, string>>): string {
    return Object.hasOwn(colors, status) ? (colors[status] ?? NEUTRAL_COLOR) : NEUTRAL_COLOR;
}

/** The picks as pill options in their colours. */
export function statusPillOptions(vocabulary: StatusLabels, colors: Readonly<Record<string, string>>): PillOption[] {
    return vocabulary.picks.map((value) => ({ value, label: vocabulary.label(value), color: statusColor(value, colors) }));
}
