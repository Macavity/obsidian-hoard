// The form that adds an entry by hand. It mounts into any host: its own dialog now, a step of a search dialog later.

import { Notice } from "obsidian";
import { type DatePickerHandle, createDatePicker } from "../../../design-system/DatePicker";
import { type ChoiceOption, choiceField, formRow, numberField, textField } from "../../../design-system/FormRows";
import { renderStarRating } from "../../../design-system/StarRating";
import type { DateFormat } from "../../../shared/domain/date";
import type { DeepReadonly } from "../../../shared/domain/deepReadonly";
import { t } from "../../../shared/i18n";
import { labelFor } from "../../../shared/i18n/labels";
import type { HoardSettings } from "../../settings/exports";
import { PICKABLE_STATUSES, type Season, type WatchType } from "../domain/model";
import type { EntryDraft } from "../domain/newEntry";
import { type FormHandle, formRoot, submitSection, typeOf, typeOptions } from "./entryFormFields";

/** The settings the add form reads. */
export type AddFormSettings = DeepReadonly<Pick<HoardSettings, "priorities" | "ratingTiers" | "halfStarRatings" | "dateFormat">>;

export interface AddFormOptions {
    settings: AddFormSettings;
    phone: boolean;
    /** True when any entry already has this name, ignoring case. */
    nameTaken: (name: string) => boolean;
    /** Creates the entry; the form stays usable when it throws. */
    onAdd: (draft: EntryDraft) => Promise<void>;
}

/** The values in the fields; no type until one is picked. */
interface Values {
    type: WatchType | undefined;
    name: string;
    episodes: number;
    runtime: number;
    releaseDate: string;
    url: string;
    status: string;
    priority: string;
    rating: number;
    dateStarted: string;
}

const DEFAULT_PRIORITY = "Medium";

/** Medium when the vocabulary has it, else its first entry; none without a vocabulary (R2). */
function defaultPriority(priorities: AddFormSettings["priorities"]): string {
    return priorities.some((p) => p.name === DEFAULT_PRIORITY) ? DEFAULT_PRIORITY : (priorities[0]?.name ?? "");
}

/** A count above 0 for a series or anime is one season "Season 1"; a film has none (A5). */
function seasonsOf(type: WatchType, episodes: number): Season[] {
    return type !== "Movie" && episodes > 0 ? [{ name: "Season 1", episodes, watched: [], skipped: [], releaseDate: "" }] : [];
}

function draftOf(v: Values, type: WatchType, name: string): EntryDraft {
    return {
        name,
        type,
        status: v.status,
        priority: v.priority,
        rating: v.rating,
        runtime: v.runtime,
        releaseDate: v.releaseDate,
        url: v.url.trim(),
        dateStarted: v.dateStarted,
        seasons: seasonsOf(type, v.episodes),
    };
}

const statusOptions = (): ChoiceOption[] => PICKABLE_STATUSES.map((value) => ({ value, label: labelFor("status", value) }));

function priorityOptions(priorities: AddFormSettings["priorities"]): ChoiceOption[] {
    return [...priorities.map((p) => ({ value: p.name, label: labelFor("priority", p.name) })), { value: "", label: t("add.noPriority") }];
}

/** Five stars with the tier label; a click repaints them with the new value. */
function renderRating(form: HTMLElement, v: Values, settings: AddFormSettings): void {
    const host = formRow(form, { label: t("add.rating") }).controlEl.createDiv();
    const paint = (): void => {
        renderStarRating(host, {
            value: v.rating,
            half: settings.halfStarRatings,
            tiers: settings.ratingTiers,
            showLabel: true,
            onChange: (rating) => {
                v.rating = rating;
                paint();
            },
        });
    };
    paint();
}

function dateField(form: HTMLElement, label: string, format: DateFormat, lenient: boolean, onChange: (iso: string) => void): DatePickerHandle {
    return createDatePicker(formRow(form, { label }).controlEl, { value: "", format, lenient, label, cls: "hoard-form__input", onChange });
}

/** The Type select; picking one clears the missing mark and shows the episodes for a series or anime only. */
function renderType(form: HTMLElement, v: Values, episodes: () => HTMLElement | null): HTMLSelectElement {
    const select = choiceField(form, {
        label: t("form.type"),
        options: typeOptions(),
        value: "",
        prompt: t("form.chooseType"),
        onChange: (value) => {
            v.type = typeOf(value);
            markMissing(select, false);
            episodes()?.toggleClass("hoard-form__row--hidden", v.type === "Movie");
        },
    });
    return select;
}

function markMissing(select: HTMLSelectElement, missing: boolean): void {
    select.toggleClass("hoard-form__input--missing", missing);
    if (missing) select.setAttribute("aria-invalid", "true");
    else select.removeAttribute("aria-invalid");
}

/** Name, episodes, duration, release date and link; returns the date pickers and the episodes row. */
function renderMedia(form: HTMLElement, v: Values, settings: AddFormSettings, onName: () => void): { dates: DatePickerHandle[]; episodes: HTMLElement } {
    textField(form, {
        label: t("form.title"),
        value: "",
        placeholder: t("form.titlePlaceholder"),
        onInput: (name) => {
            v.name = name;
            onName();
        },
    });
    const count = numberField(form, { label: t("form.episodes"), value: v.episodes, placeholder: "0", onInput: (n) => { v.episodes = n; } });
    const episodes = count.closest<HTMLElement>(".hoard-form__row") ?? count;
    numberField(form, { label: t("form.runtime"), value: v.runtime, placeholder: "24", onInput: (n) => { v.runtime = n; } });
    const release = dateField(form, t("form.releaseDate"), settings.dateFormat, true, (iso) => { v.releaseDate = iso; });
    textField(form, { label: t("form.externalLink"), value: "", inputType: "url", placeholder: "https://example.com", onInput: (url) => { v.url = url; } });
    return { dates: [release], episodes };
}

/** Status, priority, rating and start date. */
function renderLibrary(form: HTMLElement, v: Values, settings: AddFormSettings): DatePickerHandle {
    choiceField(form, { label: t("add.status"), options: statusOptions(), value: v.status, onChange: (s) => { v.status = s; } });
    choiceField(form, { label: t("add.priority"), options: priorityOptions(settings.priorities), value: v.priority, onChange: (p) => { v.priority = p; } });
    renderRating(form, v, settings);
    return dateField(form, t("add.dateStarted"), settings.dateFormat, false, (iso) => { v.dateStarted = iso; });
}

/**
 * Mounts the add form into `host`. The type comes first and has no preselection; without one, or without a name,
 * nothing is created (R1, R3). A name any entry has asks once (R4). Status starts on Plan to watch, priority on
 * Medium when the vocabulary has it (R2).
 */
export function mountAddForm(host: HTMLElement, opts: AddFormOptions): FormHandle {
    const settings = opts.settings;
    const v: Values = {
        type: undefined, name: "", episodes: 0, runtime: 0, releaseDate: "", url: "",
        status: "Plan to watch", priority: defaultPriority(settings.priorities), rating: 0, dateStarted: "",
    };
    const form = formRoot(host, opts.phone);
    let episodes: HTMLElement | null = null;
    const type = renderType(form, v, () => episodes);
    const media = renderMedia(form, v, settings, () => guard.reset());
    episodes = media.episodes;
    const dates = [...media.dates, renderLibrary(form, v, settings)];
    const guard = submitSection(form, {
        submitLabel: t("add.submit"),
        save: async (g, again) => {
            if (!v.type) {
                markMissing(type, true);
                new Notice(t("add.typeMissing"));
                return;
            }
            const name = v.name.trim();
            if (!name) {
                new Notice(t("add.emptyName"));
                return;
            }
            if (!g.pass(opts.nameTaken(name), t("add.addAnyway", { name }), again)) return;
            await opts.onAdd(draftOf(v, v.type, name));
        },
    });
    return {
        destroy: () => {
            for (const d of dates) d.destroy();
            host.empty();
        },
    };
}
