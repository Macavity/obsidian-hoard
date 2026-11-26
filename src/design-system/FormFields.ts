// Form rows that wrap a custom control: stars and a date. Like FormRows they know no Type.

import type { DateFormat } from "../shared/domain/date";
import { createDatePicker, type DatePickerHandle } from "./DatePicker";
import { formRow } from "./FormRows";
import { type RatingTier, renderStarRating } from "./StarRating";

export interface RatingFieldOptions {
    /** Already translated. */
    label: string;
    value: number;
    half: boolean;
    tiers: readonly RatingTier[];
    onChange: (rating: number) => void;
}

/** Five stars with the tier label; a click repaints them with the new value. */
export function ratingField(form: HTMLElement, opts: RatingFieldOptions): void {
    const host = formRow(form, { label: opts.label }).controlEl.createDiv();
    const paint = (value: number): void => {
        renderStarRating(host, {
            value,
            half: opts.half,
            tiers: opts.tiers,
            showLabel: true,
            onChange: (rating) => {
                opts.onChange(rating);
                paint(rating);
            },
        });
    };
    paint(opts.value);
}

export interface DateFieldOptions {
    /** Already translated. */
    label: string;
    value: string;
    format: DateFormat;
    /** Also accepts year-first input; for release dates. */
    lenient: boolean;
    onChange: (iso: string) => void;
}

export function dateField(form: HTMLElement, opts: DateFieldOptions): DatePickerHandle {
    return createDatePicker(formRow(form, { label: opts.label }).controlEl, { ...opts, cls: "hoard-form__input" });
}
