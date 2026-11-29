// The comic form: adds a comic by hand (step 2 of the add dialog) and edits one. Title, author, category, platform, status,
// rating, whether chapters or volumes are tracked and their counters, cover, link and dates; an edit also shows the
// source ids.

import { Notice } from "obsidian";
import { chipsField } from "../../../design-system/ChipsInput";
import type { DatePickerHandle } from "../../../design-system/DatePicker";
import { dateField, ratingField } from "../../../design-system/FormFields";
import { type ChoiceOption, choiceField, numberField, textField, toggleField } from "../../../design-system/FormRows";
import { platformField } from "../../../design-system/PlatformField";
import { type FormHandle, formRoot, submitSection } from "../../../design-system/FormShell";
import { t } from "../../../shared/i18n";
import { labelFor } from "../../../shared/i18n/labels";
import type { ReadonlySettings } from "../../settings/exports";
import { type ComicDraft } from "../domain/newComic";
import { PICKABLE_COMIC_STATUSES } from "../domain/model";
import type { TrackingMode } from "../domain/progress";

/** The settings the comic form reads. */
export type ComicFormSettings = Pick<ReadonlySettings, "ratingTiers" | "halfStarRatings" | "dateFormat" | "readPlatforms">;

export interface ComicFormOptions {
    settings: ComicFormSettings;
    phone: boolean;
    /** Adding: Back of the dialog leaves, the source ids stay out. Editing: a Cancel button and the source ids. */
    purpose: "add" | "edit";
    /** The values the fields start with; an edit hands on the whole draft, changed or not. */
    initial: ComicDraft;
    /** True when another entry already has this name, ignoring case. */
    nameTaken(name: string): boolean;
    /** The categories and the authors the comics use, offered while typing one. */
    categories: () => readonly string[];
    authors: () => readonly string[];
    /** Saves the draft; the form stays usable when it throws. */
    onSubmit: (draft: ComicDraft) => Promise<void>;
    onCancel?: () => void;
    /**
     * True when the draft deviates from what the source says, so the totals lock switches on by itself. Adding without
     * it shows no lock toggle; editing always shows it.
     */
    lockRule?: (draft: ComicDraft) => boolean;
}

const HIDDEN = "hoard-form__row--hidden";

const rowOf = (input: HTMLElement): HTMLElement => input.closest<HTMLElement>(".hoard-form__row") ?? input;

/** The picks, with the status the entry has when it is not one: To be released and an unknown status survive a save. */
function statusOptions(current: string): ChoiceOption[] {
    const known: readonly string[] = PICKABLE_COMIC_STATUSES;
    const values = known.includes(current) ? known : [...known, current];
    return values.map((value) => ({ value, label: labelFor("comicStatus", value) }));
}

function modeOptions(): ChoiceOption[] {
    return [
        { value: "chapters", label: t("comics.form.modeChapters") },
        { value: "volumes", label: t("comics.form.modeVolumes") },
    ];
}

const modeOf = (value: string): TrackingMode => (value === "volumes" ? "volumes" : "chapters");

/** Title, author, category, platform, status and rating. */
function renderIdentity(form: HTMLElement, v: ComicDraft, opts: ComicFormOptions, onName: () => void): void {
    textField(form, {
        label: t("form.title"),
        value: v.name,
        placeholder: t("form.titlePlaceholder"),
        onInput: (name) => {
            v.name = name;
            onName();
        },
    });
    chipsField(form, { label: t("comics.form.author"), values: v.author, suggestions: opts.authors, placeholder: t("comics.form.authorPlaceholder"), onChange: (values) => { v.author = values; } });
    chipsField(form, { label: t("form.category"), values: v.category, suggestions: opts.categories, placeholder: t("form.categoryPlaceholder"), onChange: (values) => { v.category = values; } });
    platformField(form, { values: v.platform, platforms: opts.settings.readPlatforms, onChange: (values) => { v.platform = values; } });
    choiceField(form, { label: t("add.status"), options: statusOptions(v.status), value: v.status, onChange: (status) => { v.status = status; } });
    ratingField(form, { label: t("add.rating"), value: v.rating, half: opts.settings.halfStarRatings, tiers: opts.settings.ratingTiers, onChange: (rating) => { v.rating = rating; } });
}

/**
 * The mode choice and the counters it swaps: chapters read and total in chapter mode, the number of volumes in volume
 * mode. A comic that already has volumes shows no count (its volumes are edited in the detail view).
 */
function renderProgress(form: HTMLElement, v: ComicDraft, onChange: () => void): void {
    const hadVolumes = v.mode === "volumes";
    choiceField(form, {
        label: t("comics.form.mode"),
        options: modeOptions(),
        value: v.mode,
        onChange: (value) => {
            v.mode = modeOf(value);
            show();
            onChange();
        },
    });
    const read = numberField(form, { label: t("comics.detail.chapters.label"), value: v.chaptersRead, placeholder: "0", onInput: (n) => { v.chaptersRead = n; } });
    const total = numberField(form, { label: t("comics.detail.chapters.total"), desc: t("comics.detail.chapters.totalHint"), value: v.totalChapters, placeholder: "0", onInput: (n) => { v.totalChapters = n; onChange(); } });
    const count = numberField(form, { label: t("comics.form.volumeCount"), value: v.volumeCount, placeholder: "0", onInput: (n) => { v.volumeCount = n; onChange(); } });
    const show = (): void => {
        rowOf(read).toggleClass(HIDDEN, v.mode === "volumes");
        rowOf(total).toggleClass(HIDDEN, v.mode === "volumes");
        rowOf(count).toggleClass(HIDDEN, v.mode !== "volumes" || hadVolumes);
    };
    show();
}

/**
 * The "keep as they are" row. The rule switches it on when the draft starts to deviate; after a manual off it waits
 * until the deviation went away and came back. Returns the hook to call after a counter changed.
 */
function renderTotalsLock(form: HTMLElement, v: ComicDraft, rule: (draft: ComicDraft) => boolean): () => void {
    const toggle = toggleField(form, {
        label: t("comics.form.totalsLocked"),
        desc: t("comics.form.totalsLockedHelp"),
        value: v.totalsLocked,
        onChange: (on) => { v.totalsLocked = on; },
    });
    let deviating = false;
    return () => {
        const now = rule(v);
        if (now && !deviating) {
            v.totalsLocked = true;
            toggle.set(true);
        }
        deviating = now;
    };
}

/** Cover, link, start and release date; returns the date pickers. */
function renderDetails(form: HTMLElement, v: ComicDraft, settings: ComicFormSettings): DatePickerHandle[] {
    textField(form, { label: t("edit.coverUrl"), desc: t("edit.coverHelp"), value: v.cover, inputType: "url", placeholder: "https://example.com/cover.jpg", onInput: (cover) => { v.cover = cover; } });
    textField(form, { label: t("form.externalLink"), value: v.url, inputType: "url", placeholder: "https://example.com", onInput: (url) => { v.url = url; } });
    const started = dateField(form, { label: t("add.dateStarted"), value: v.dateStarted, format: settings.dateFormat, lenient: false, onChange: (iso) => { v.dateStarted = iso; } });
    const release = dateField(form, { label: t("form.releaseDate"), value: v.releaseDate, format: settings.dateFormat, lenient: true, onChange: (iso) => { v.releaseDate = iso; } });
    return [started, release];
}

function renderSourceIds(form: HTMLElement, v: ComicDraft): void {
    numberField(form, { label: t("comics.form.malId"), value: v.malId, onInput: (n) => { v.malId = n; } });
    numberField(form, { label: t("comics.form.comicVineId"), value: v.comicVineId, onInput: (n) => { v.comicVineId = n; } });
    textField(form, { label: t("comics.form.wikidataId"), value: v.wikidataId, placeholder: "Q…", onInput: (id) => { v.wikidataId = id.trim(); } });
}

/** The texts that differ between adding and editing. */
function textsFor(purpose: ComicFormOptions["purpose"]) {
    return purpose === "add"
        ? { submit: t("add.submit"), emptyName: t("add.emptyName"), anyway: (name: string) => t("add.addAnyway", { name }) }
        : { submit: t("edit.saveChanges"), emptyName: t("edit.emptyName"), anyway: (name: string) => t("edit.saveAnyway", { name }) };
}

/**
 * Mounts the comic form into `host`. A title is required; a name another entry has asks once. The mode choice swaps
 * the counters; the draft handed to `onSubmit` carries every field, trimmed.
 */
export function mountComicForm(host: HTMLElement, opts: ComicFormOptions): FormHandle {
    const v: ComicDraft = { ...opts.initial, author: [...opts.initial.author], category: [...opts.initial.category], platform: [...opts.initial.platform] };
    const texts = textsFor(opts.purpose);
    const form = formRoot(host, opts.phone);
    renderIdentity(form, v, opts, () => guard.reset());
    let onProgress = (): void => undefined;
    renderProgress(form, v, () => onProgress());
    if (opts.lockRule || opts.purpose === "edit") onProgress = renderTotalsLock(form, v, opts.lockRule ?? (() => false));
    const dates = renderDetails(form, v, opts.settings);
    if (opts.purpose === "edit") renderSourceIds(form, v);
    const guard = submitSection(form, {
        submitLabel: texts.submit,
        ...(opts.onCancel ? { onCancel: opts.onCancel } : {}),
        save: async (g, again) => {
            const name = v.name.trim();
            if (!name) {
                new Notice(texts.emptyName);
                return;
            }
            if (!g.pass(opts.nameTaken(name), texts.anyway(name), again)) return;
            await opts.onSubmit({ ...v, name, url: v.url.trim(), cover: v.cover.trim() });
        },
    });
    return {
        destroy: () => {
            for (const d of dates) d.destroy();
            host.empty();
        },
    };
}
