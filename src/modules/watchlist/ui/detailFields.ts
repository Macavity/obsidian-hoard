// Rating, notes, dates and footer of the detail view (R5–R8, R11, R12, R14).

import { setTooltip } from "obsidian";
import { type DatePickerHandle, createDatePicker } from "../../../design-system/DatePicker";
import { createIconButton } from "../../../design-system/IconButton";
import { renderStarRating } from "../../../design-system/StarRating";
import { toIsoDate } from "../../../shared/domain/date";
import { t, type TranslationKey } from "../../../shared/i18n";
import type { WatchEntry } from "../domain/model";
import { withReleaseDate } from "../domain/release";
import type { DetailEditor } from "./detailContext";

/** Five stars with the tier label; a click saves at once (R5). */
export function paintRating(host: HTMLElement, editor: DetailEditor): void {
    const settings = editor.settings();
    renderStarRating(host, {
        value: editor.current().rating,
        half: settings.halfStarRatings,
        tiers: settings.ratingTiers,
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

/**
 * The text under `## Notes`, growing with its content. It is read from the note on open (until the user types)
 * and saved when the field is left or the view closes, only when it changed (R6).
 */
export function renderNotes(host: HTMLElement, load: () => Promise<string>, save: (text: string) => void): NotesField {
    host.createDiv({ cls: "hoard-detail__label", text: t("detail.notes") });
    const field = host.createEl("textarea", { cls: "hoard-detail__notes-input", attr: { rows: "3", placeholder: t("detail.addNotes"), "aria-label": t("detail.notes") } });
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

type DateKey = "dateStarted" | "dateFinished" | "releaseDate";

interface DateField {
    key: DateKey;
    label: TranslationKey;
    lenient: boolean;
    change(e: WatchEntry, iso: string): WatchEntry;
}

const DATE_FIELDS: readonly DateField[] = [
    { key: "dateStarted", label: "detail.dateStarted", lenient: false, change: (e, iso) => ({ ...e, dateStarted: iso }) },
    { key: "dateFinished", label: "detail.dateFinished", lenient: false, change: (e, iso) => ({ ...e, dateFinished: iso }) },
    // a future release date makes the entry To be released, once (R8)
    { key: "releaseDate", label: "detail.releaseDate", lenient: true, change: (e, iso) => withReleaseDate(e, iso, toIsoDate(new Date())) },
];

/** Started, watched and release date, each a field with a calendar; a committed date saves at once (R7, R8). */
export function renderDates(host: HTMLElement, editor: DetailEditor): DatePickerHandle[] {
    const entry = editor.current();
    const format = editor.settings().dateFormat;
    return DATE_FIELDS.map((f) => {
        const row = host.createDiv({ cls: "hoard-detail__date" });
        const label = t(f.label);
        row.createSpan({ cls: "hoard-detail__label", text: label });
        return createDatePicker(row, {
            value: entry[f.key],
            format,
            lenient: f.lenient,
            label,
            onChange: (iso) => {
                void editor.edit((e) => f.change(e, iso));
            },
        });
    });
}

/** Shows the dates of `entry` in the fields `renderDates` returned, e.g. after the film's button set the watched date. */
export function paintDates(fields: readonly DatePickerHandle[], entry: WatchEntry): void {
    DATE_FIELDS.forEach((f, i) => fields[i]?.setValue(entry[f.key]));
}

/** What the footer buttons do. */
export interface FooterHandlers {
    onRemove: () => void;
    onFavorite: () => void;
    onEdit: () => void;
}

/** The parts of the footer the detail view keeps: the slot of the collection button and the heart. */
export interface FooterParts {
    collection: HTMLElement;
    favorite: HTMLButtonElement;
}

/** The heart shows whether the entry is a favourite: filled and red when it is, tooltip and label name the next click. */
export function paintFavorite(btn: HTMLElement, on: boolean): void {
    const label = t(on ? "detail.favorite.remove" : "detail.favorite.add");
    btn.toggleClass("is-active", on);
    btn.setAttr("aria-label", label);
    setTooltip(btn, label);
}

/**
 * Remove, the favourite heart between the two, and at the other end Edit with a slot before it for the collection
 * button; the footer stays at the bottom of the scrolling dialog (R11, R12, R14).
 */
export function renderFooter(host: HTMLElement, handlers: FooterHandlers): FooterParts {
    const footer = host.createDiv({ cls: "hoard-detail__footer" });
    footer.createEl("button", { cls: "mod-warning", text: t("detail.remove"), attr: { type: "button" } }).addEventListener("click", handlers.onRemove);
    const favorite = createIconButton(footer, { icon: "heart", label: t("detail.favorite.add"), cls: "hoard-detail__favorite" });
    favorite.addEventListener("click", handlers.onFavorite);
    const actions = footer.createDiv({ cls: "hoard-detail__footer-actions" });
    const slot = actions.createDiv({ cls: "hoard-detail__collection" });
    actions.createEl("button", { cls: "mod-cta", text: t("detail.edit"), attr: { type: "button" } }).addEventListener("click", handlers.onEdit);
    return { collection: slot, favorite };
}
