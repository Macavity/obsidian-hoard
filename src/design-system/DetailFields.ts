// Rating, notes, dates and footer of a detail view for an entry of any owner; the texts arrive translated, the
// changes as a function over the entry.

import { setTooltip } from "obsidian";
import type { DateFormat } from "../shared/domain/date";
import type { EntryBase } from "../shared/domain/entry";
import { createDatePicker, type DatePickerHandle } from "./DatePicker";
import { createIconButton } from "./IconButton";
import { type RatingTier, renderStarRating } from "./StarRating";

/** The entry a detail view shows and the one way to change it. */
export interface FieldEditor<E extends EntryBase> {
    current: () => E;
    /** Saves `change` applied to the entry as it is when the save runs. */
    edit: (change: (e: E) => E) => Promise<void>;
}

/** Five stars with the tier label; a click saves at once. */
export function paintRating<E extends EntryBase>(host: HTMLElement, editor: FieldEditor<E>, look: { half: boolean; tiers: readonly RatingTier[] }): void {
    renderStarRating(host, {
        value: editor.current().rating,
        half: look.half,
        tiers: look.tiers,
        showLabel: true,
        onChange: (rating) => {
            void editor.edit((e) => ({ ...e, rating }));
        },
    });
}

/** The notes field; `commit` saves its text when it differs from what the note holds. */
export interface NotesField {
    commit(): void;
}

export interface NotesTexts {
    label: string;
    placeholder: string;
}

/**
 * The text under `## Notes`, growing with its content. It is read from the note on open (until the user types)
 * and saved when the field is left or the view closes, only when it changed.
 */
export function renderNotes(host: HTMLElement, texts: NotesTexts, load: () => Promise<string>, save: (text: string) => void): NotesField {
    host.createDiv({ cls: "hoard-detail__label", text: texts.label });
    const field = host.createEl("textarea", { cls: "hoard-detail__notes-input", attr: { rows: "3", placeholder: texts.placeholder, "aria-label": texts.label } });
    let saved = "";
    let typed = false;
    const grow = (): void => {
        field.setCssProps({ "--hoard-detail-notes-height": "auto" });
        field.setCssProps({ "--hoard-detail-notes-height": `${field.scrollHeight}px` });
    };
    const commit = (): void => {
        if (field.value === saved) return;
        saved = field.value;
        save(field.value);
    };
    field.addEventListener("input", () => {
        typed = true;
        grow();
    });
    field.addEventListener("blur", commit);
    load()
        .then((text) => {
            if (typed) return;
            saved = text;
            field.value = text;
            grow();
        })
        .catch((e: unknown) => console.error("[Hoard] could not read the notes", e));
    return { commit };
}

export type DateKey = "dateStarted" | "dateFinished" | "releaseDate";

/** One date field of an entry: its label, whether year-first input is accepted, and how a committed date changes the entry. */
export interface DateFieldDef<E extends EntryBase> {
    key: DateKey;
    /** Already translated; shown above the field and its accessible name. */
    label: string;
    lenient: boolean;
    change: (e: E, iso: string) => E;
}

export interface DateLabels {
    started: string;
    finished: string;
    release: string;
}

/**
 * Started, finished and release date; `releaseChange` says what a committed release date does (a future one makes
 * the entry To be released). The other two just set the date.
 */
export function standardDates<E extends EntryBase>(labels: DateLabels, releaseChange: (e: E, iso: string) => E): DateFieldDef<E>[] {
    return [
        { key: "dateStarted", label: labels.started, lenient: false, change: (e, iso) => ({ ...e, dateStarted: iso }) },
        { key: "dateFinished", label: labels.finished, lenient: false, change: (e, iso) => ({ ...e, dateFinished: iso }) },
        { key: "releaseDate", label: labels.release, lenient: true, change: releaseChange },
    ];
}

/** The date fields of a detail view. */
export interface DatesField<E extends EntryBase> {
    /** Shows the dates of `entry` (saved elsewhere) without reporting a change. */
    show(entry: E): void;
    /** Closes the calendars. */
    destroy(): void;
}

/** One labelled field with a calendar per definition; a committed date saves at once through `editor`. */
export function renderDates<E extends EntryBase>(host: HTMLElement, editor: FieldEditor<E>, format: DateFormat, defs: readonly DateFieldDef<E>[]): DatesField<E> {
    const entry = editor.current();
    const pickers: DatePickerHandle[] = defs.map((f) => {
        const row = host.createDiv({ cls: "hoard-detail__date" });
        row.createSpan({ cls: "hoard-detail__label", text: f.label });
        return createDatePicker(row, {
            value: entry[f.key],
            format,
            lenient: f.lenient,
            label: f.label,
            onChange: (iso) => {
                void editor.edit((e) => f.change(e, iso));
            },
        });
    });
    return {
        show: (shown) => defs.forEach((f, i) => pickers[i]?.setValue(shown[f.key])),
        destroy: () => pickers.forEach((p) => p.destroy()),
    };
}

/** What the footer buttons do; without `onEdit` there is no Edit button. */
export interface FooterHandlers {
    onRemove: () => void;
    onFavorite: () => void;
    onEdit?: () => void;
}

/** Already translated button texts. */
export interface FooterTexts {
    remove: string;
    addFavorite: string;
    edit: string;
}

/** The parts of the footer the detail view keeps: the slot before Edit and the heart. */
export interface FooterParts {
    slot: HTMLElement;
    favorite: HTMLButtonElement;
}

/** The heart shows whether the entry is a favourite: filled and red when it is, tooltip and label name the next click. */
export function paintFavorite(btn: HTMLElement, on: boolean, labels: { add: string; remove: string }): void {
    const label = on ? labels.remove : labels.add;
    btn.toggleClass("is-active", on);
    btn.setAttr("aria-label", label);
    setTooltip(btn, label);
}

/**
 * Remove, the favourite heart between the two, and at the other end Edit with a slot before it (`slotCls` names the
 * slot's class); the footer stays at the bottom of the scrolling dialog.
 */
export function renderFooter(host: HTMLElement, texts: FooterTexts, handlers: FooterHandlers, slotCls = "hoard-detail__slot"): FooterParts {
    const footer = host.createDiv({ cls: "hoard-detail__footer" });
    footer.createEl("button", { cls: "mod-warning", text: texts.remove, attr: { type: "button" } }).addEventListener("click", handlers.onRemove);
    const favorite = createIconButton(footer, { icon: "heart", label: texts.addFavorite, cls: "hoard-detail__favorite" });
    favorite.addEventListener("click", handlers.onFavorite);
    const actions = footer.createDiv({ cls: "hoard-detail__footer-actions" });
    const slot = actions.createDiv({ cls: slotCls });
    if (handlers.onEdit) actions.createEl("button", { cls: "mod-cta", text: texts.edit, attr: { type: "button" } }).addEventListener("click", handlers.onEdit);
    return { slot, favorite };
}
