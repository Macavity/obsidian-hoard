// The form that adds an entry: step 2 of the add dialog, prefilled from a search hit or blank for an entry by hand.

import { Notice } from "obsidian";
import { chipsField } from "../../../design-system/ChipsInput";
import { type DatePickerHandle, createDatePicker } from "../../../design-system/DatePicker";
import { type ChoiceOption, choiceField, formRow, numberField, textField } from "../../../design-system/FormRows";
import { renderStarRating } from "../../../design-system/StarRating";
import type { MediaDetails } from "../../../shared/api/mediaTypes";
import type { DateFormat } from "../../../shared/domain/date";
import { t } from "../../../shared/i18n";
import { labelFor } from "../../../shared/i18n/labels";
import type { ReadonlySettings } from "../../settings/exports";
import { PICKABLE_STATUSES, type Season, type WatchType } from "../domain/model";
import type { EntryDraft } from "../domain/newEntry";
import { type FormHandle, formRoot, submitSection, typeOf, typeOptions } from "./entryFormFields";

/** The settings the add form reads. */
export type AddFormSettings = Pick<ReadonlySettings, "priorities" | "ratingTiers" | "halfStarRatings" | "dateFormat">;

/** What the form starts with: the type, the title and, for a search hit, what the sources know about it. */
export interface AddPrefill {
    type: WatchType;
    name: string;
    /** Fills the media fields; its ids, cover and seasons go into the note unseen. */
    details?: MediaDetails;
}

export interface AddFormOptions {
    settings: AddFormSettings;
    phone: boolean;
    /** True when any entry already has this name, ignoring case. */
    nameTaken: (name: string) => boolean;
    /** The categories the watchlist uses, offered while typing one. */
    categories: () => readonly string[];
    /** Without it the form starts blank and without a type. */
    prefill?: AddPrefill;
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
    category: string[];
}

const DEFAULT_PRIORITY = "Medium";

/** Medium when the vocabulary has it, else its first entry; none without a vocabulary (R2). */
export function defaultPriority(priorities: AddFormSettings["priorities"]): string {
    return priorities.some((p) => p.name === DEFAULT_PRIORITY) ? DEFAULT_PRIORITY : (priorities[0]?.name ?? "");
}

const newSeason = (name: string, episodes: number, releaseDate: string): Season => ({ name, episodes, watched: [], skipped: [], releaseDate });

const episodeTotal = (details: MediaDetails | undefined): number => (details?.seasons ?? []).reduce((sum, s) => sum + s.episodes, 0);

/**
 * A film has none. A series or anime takes the seasons of the source while the episodes field still shows their
 * total; otherwise a count above 0 is one season "Season 1" (A5).
 */
function seasonsOf(type: WatchType, episodes: number, details: MediaDetails | undefined): Season[] {
    if (type === "Movie") return [];
    if (details && details.seasons.length > 0 && episodes === episodeTotal(details)) {
        return details.seasons.map((s) => newSeason(s.name, s.episodes, s.releaseDate));
    }
    return episodes > 0 ? [newSeason("Season 1", episodes, "")] : [];
}

/** What only the sources fill: the ids and the cover. */
function sourceFields(details: MediaDetails | undefined): Partial<EntryDraft> {
    if (!details) return {};
    return { imdbId: details.imdbId, tmdbId: details.tmdbId, malId: details.malId, cover: details.posterUrl };
}

function draftOf(v: Values, type: WatchType, name: string, details: MediaDetails | undefined): EntryDraft {
    return {
        ...sourceFields(details),
        name,
        type,
        status: v.status,
        priority: v.priority,
        rating: v.rating,
        runtime: v.runtime,
        releaseDate: v.releaseDate,
        url: v.url.trim(),
        dateStarted: v.dateStarted,
        category: v.category,
        seasons: seasonsOf(type, v.episodes, details),
    };
}

/** The values the fields start with. */
function initialValues(settings: AddFormSettings, prefill: AddPrefill | undefined): Values {
    const details = prefill?.details;
    return {
        type: prefill?.type,
        name: prefill?.name ?? "",
        episodes: episodeTotal(details),
        runtime: details?.runtime ?? 0,
        releaseDate: details?.releaseDate ?? "",
        url: details?.url ?? "",
        status: "Plan to watch",
        priority: defaultPriority(settings.priorities),
        rating: 0,
        dateStarted: "",
        category: [],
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

interface DateFieldOptions {
    label: string;
    value: string;
    format: DateFormat;
    lenient: boolean;
    onChange: (iso: string) => void;
}

function dateField(form: HTMLElement, opts: DateFieldOptions): DatePickerHandle {
    return createDatePicker(formRow(form, { label: opts.label }).controlEl, { ...opts, cls: "hoard-form__input" });
}

/** A film has no episodes: the row is hidden while the type is Movie. */
const showEpisodesFor = (episodes: HTMLElement | null, type: WatchType | undefined): void => {
    episodes?.toggleClass("hoard-form__row--hidden", type === "Movie");
};

/** The Type select; picking one clears the missing mark and shows the episodes for a series or anime only. */
function renderType(form: HTMLElement, v: Values, episodes: () => HTMLElement | null): HTMLSelectElement {
    const select = choiceField(form, {
        label: t("form.type"),
        options: typeOptions(),
        value: v.type ?? "",
        prompt: t("form.chooseType"),
        onChange: (value) => {
            v.type = typeOf(value);
            markMissing(select, false);
            showEpisodesFor(episodes(), v.type);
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
        value: v.name,
        placeholder: t("form.titlePlaceholder"),
        onInput: (name) => {
            v.name = name;
            onName();
        },
    });
    const count = numberField(form, { label: t("form.episodes"), value: v.episodes, placeholder: "0", onInput: (n) => { v.episodes = n; } });
    const episodes = count.closest<HTMLElement>(".hoard-form__row") ?? count;
    numberField(form, { label: t("form.runtime"), value: v.runtime, placeholder: "24", onInput: (n) => { v.runtime = n; } });
    const release = dateField(form, { label: t("form.releaseDate"), value: v.releaseDate, format: settings.dateFormat, lenient: true, onChange: (iso) => { v.releaseDate = iso; } });
    textField(form, { label: t("form.externalLink"), value: v.url, inputType: "url", placeholder: "https://example.com", onInput: (url) => { v.url = url; } });
    return { dates: [release], episodes };
}

/** Status, priority, rating, start date and category. */
function renderLibrary(form: HTMLElement, v: Values, opts: AddFormOptions): DatePickerHandle {
    const settings = opts.settings;
    choiceField(form, { label: t("add.status"), options: statusOptions(), value: v.status, onChange: (s) => { v.status = s; } });
    choiceField(form, { label: t("add.priority"), options: priorityOptions(settings.priorities), value: v.priority, onChange: (p) => { v.priority = p; } });
    renderRating(form, v, settings);
    const started = dateField(form, { label: t("add.dateStarted"), value: "", format: settings.dateFormat, lenient: false, onChange: (iso) => { v.dateStarted = iso; } });
    chipsField(form, {
        label: t("form.category"),
        values: v.category,
        suggestions: opts.categories,
        placeholder: t("form.categoryPlaceholder"),
        onChange: (values) => { v.category = values; },
    });
    return started;
}

/** The seasons the source knows, as one line of text; nothing without them. */
function renderSeasonsInfo(form: HTMLElement, details: MediaDetails | undefined): void {
    const seasons = details?.seasons ?? [];
    if (seasons.length === 0) return;
    const text = seasons.map((s) => `${s.name} · ${s.episodes}`).join(", ");
    formRow(form, { label: t("add.seasons"), desc: text });
}

/**
 * Mounts the add form into `host`. The type comes first, preset from the prefill, else unchosen; without one, or
 * without a name, nothing is created (R1, R3). A name any entry has asks once (R4). Status starts on Plan to watch,
 * priority on Medium when the vocabulary has it (R2), category empty.
 */
export function mountAddForm(host: HTMLElement, opts: AddFormOptions): FormHandle {
    const settings = opts.settings;
    const details = opts.prefill?.details;
    const v = initialValues(settings, opts.prefill);
    const form = formRoot(host, opts.phone);
    let episodes: HTMLElement | null = null;
    const type = renderType(form, v, () => episodes);
    const media = renderMedia(form, v, settings, () => guard.reset());
    episodes = media.episodes;
    showEpisodesFor(episodes, v.type);
    renderSeasonsInfo(form, details);
    const dates = [...media.dates, renderLibrary(form, v, opts)];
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
            await opts.onAdd(draftOf(v, v.type, name, details));
        },
    });
    return {
        destroy: () => {
            for (const d of dates) d.destroy();
            host.empty();
        },
    };
}
