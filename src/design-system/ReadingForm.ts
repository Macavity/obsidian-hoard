// The add and edit form of an owner whose entries are read (comics, books): title, author, category, platform, status
// and rating, the owner's progress fields, the lock of the source's totals, cover, link and dates, and on an edit the
// owner's source ids. A title is
// required and a name another entry has asks once. Knows no Type: the owner hands in its statuses, wording and fields.

import { Notice } from "obsidian";
import type { DateFormat } from "../shared/domain/date";
import { t } from "../shared/i18n";
import { usedCategories, usedNames } from "../shared/listing/category";
import { chipsField } from "./ChipsInput";
import type { DatePickerHandle } from "./DatePicker";
import { saveFetched } from "./FetchedForm";
import { dateField, ratingField } from "./FormFields";
import { choiceField, ruleToggleField, textField } from "./FormRows";
import { type FormHandle, formRoot, submitSection } from "./FormShell";
import { type ConfiguredPlatform, platformField } from "./PlatformField";
import type { RatingTier } from "./StarRating";
import { type StatusLabels, statusChoices } from "./statusVocabulary";

/** The fields of the draft the form edits itself; the owner's draft adds its own. */
export interface ReadingDraft {
    name: string;
    author: string[];
    category: string[];
    platform: string[];
    /** A known status, or the one an entry already has (an unknown one is kept as written). */
    status: string;
    rating: number;
    cover: string;
    url: string;
    dateStarted: string;
    releaseDate: string;
    /** The user keeps the source's totals as they are (`Totals Locked`). */
    totalsLocked: boolean;
}

/** The settings the form reads. */
export interface ReadingFormSettings {
    ratingTiers: readonly RatingTier[];
    halfStarRatings: boolean;
    dateFormat: DateFormat;
    readPlatforms: readonly ConfiguredPlatform[];
}

/** What the form takes from the entries: names taken, and the categories and authors in use. */
export interface FormLookups {
    /** True when another entry already has this name, ignoring case. */
    nameTaken(name: string): boolean;
    /** The categories and the authors the owner's entries use, offered while typing one. */
    categories: () => readonly string[];
    authors: () => readonly string[];
}

export interface ReadingFormOptions<D extends ReadingDraft> extends FormLookups {
    settings: ReadingFormSettings;
    phone: boolean;
    /** Adding: Back of the dialog leaves, the source ids stay out. Editing: a Cancel button and the source ids. */
    purpose: "add" | "edit";
    /** The values the fields start with; an edit hands on the whole draft, changed or not. */
    initial: D;
    /** Saves the draft; the form stays usable when it throws. */
    onSubmit: (draft: D) => Promise<void>;
    onCancel?: () => void;
    /**
     * True when the draft deviates from what the source says, so the lock of the source's totals switches on by
     * itself. Adding without it shows no lock toggle; editing always shows it.
     */
    lockRule?: (draft: D) => boolean;
}

/** What the owner adds to the form. */
export interface ReadingFormBody<D extends ReadingDraft> {
    statuses: StatusLabels;
    /** The author field's label and placeholder, already translated. */
    author: { label: string; placeholder: string };
    /** The lock row's label and help, already translated. */
    lock: { label: string; desc: string };
    /**
     * Draws the owner's fields after the rating into `form`, editing `v`; `changed` is called after a total changed, so
     * the lock follows the rule. May return a check run on submit, which gives the draft to save or null to stay (it
     * then says why).
     */
    fields(form: HTMLElement, v: D, changed: () => void): ((v: D) => D | null) | undefined;
    /** Draws the source ids, which only an edit shows. */
    sourceIds(form: HTMLElement, v: D): void;
}

/** The lookups from the owner's entries; `nameTaken` is the writer's (an edit leaves its own entry out). */
function formLookups(entries: { list(): readonly { category: readonly string[]; author: readonly string[] }[] }, nameTaken: (name: string) => boolean): FormLookups {
    return {
        nameTaken,
        categories: () => usedCategories(entries.list()),
        authors: () => usedNames(entries.list().map((e) => e.author)),
    };
}

/** The options every reading form starts from: the settings now, the layout and the lookups. */
export function formBase(
    settings: { get(): ReadingFormSettings },
    isPhone: () => boolean,
    entries: Parameters<typeof formLookups>[0],
    nameTaken: (name: string) => boolean,
): Pick<ReadingFormOptions<ReadingDraft>, "settings" | "phone"> & FormLookups {
    return { settings: settings.get(), phone: isPhone(), ...formLookups(entries, nameTaken) };
}

/** What the add dialog's forms of a reading owner need: the settings, the entries, the writer and the cache. */
export interface ReadingAddParts<E, F> {
    settings: { get(): ReadingFormSettings };
    isPhone: () => boolean;
    entries: Parameters<typeof formLookups>[0];
    writer: { create(entry: E): Promise<string | null>; nameTaken(name: string): boolean };
    refresh: { adopt(id: string, fetched: F): Promise<void> };
    now?: () => Date;
}

/**
 * The two things every add form of a reading owner shares: `formStart` (the options a form starts from) and `saver`,
 * which writes the note `toEntry` makes of the draft, keeps the source's answer and reports the new entry as `kind`.
 */
export function readingAdd<K extends string, E, D extends { name: string }, F>(parts: ReadingAddParts<E, F>, kind: K, toEntry: (draft: D, now: Date) => E) {
    const now = parts.now ?? ((): Date => new Date());
    return {
        formStart: () => formBase(parts.settings, parts.isPhone, parts.entries, (name) => parts.writer.nameTaken(name)),
        saver: (ctx: { done(result: { kind: K; id: string }): void }) => (draft: D, fetched: F | null): Promise<void> =>
            saveFetched(() => parts.writer.create(toEntry(draft, now())), draft.name, fetched, (id, data) => parts.refresh.adopt(id, data), (id) => ctx.done({ kind, id })),
    };
}

/** Title, author, category, platform, status and rating. */
function renderIdentity<D extends ReadingDraft>(form: HTMLElement, v: D, opts: ReadingFormOptions<D>, body: ReadingFormBody<D>, onName: () => void): void {
    textField(form, {
        label: t("form.title"),
        value: v.name,
        placeholder: t("form.titlePlaceholder"),
        onInput: (name) => {
            v.name = name;
            onName();
        },
    });
    chipsField(form, { label: body.author.label, values: v.author, suggestions: opts.authors, placeholder: body.author.placeholder, onChange: (values) => { v.author = values; } });
    chipsField(form, { label: t("form.category"), values: v.category, suggestions: opts.categories, placeholder: t("form.categoryPlaceholder"), onChange: (values) => { v.category = values; } });
    platformField(form, { values: v.platform, platforms: opts.settings.readPlatforms, onChange: (values) => { v.platform = values; } });
    choiceField(form, { label: t("add.status"), options: statusChoices(body.statuses, v.status), value: v.status, onChange: (status) => { v.status = status; } });
    ratingField(form, { label: t("add.rating"), value: v.rating, half: opts.settings.halfStarRatings, tiers: opts.settings.ratingTiers, onChange: (rating) => { v.rating = rating; } });
}

/**
 * The "keep as they are" row. The rule switches it on while the draft deviates and back off when it no longer does;
 * a manual off waits until the deviation went away and came back. Returns the hook to call after a total changed.
 */
function renderLock(form: HTMLElement, v: ReadingDraft, texts: { label: string; desc: string }, rule: () => boolean): () => void {
    const toggle = ruleToggleField(form, { ...texts, value: v.totalsLocked, onChange: (on) => { v.totalsLocked = on; } });
    return () => toggle.follow(rule());
}

/** Cover, link, start and release date; returns the date pickers. */
function renderDetails(form: HTMLElement, v: ReadingDraft, settings: ReadingFormSettings): DatePickerHandle[] {
    textField(form, { label: t("edit.coverUrl"), desc: t("edit.coverHelp"), value: v.cover, inputType: "url", placeholder: "https://example.com/cover.jpg", onInput: (cover) => { v.cover = cover; } });
    textField(form, { label: t("form.externalLink"), value: v.url, inputType: "url", placeholder: "https://example.com", onInput: (url) => { v.url = url; } });
    const started = dateField(form, { label: t("add.dateStarted"), value: v.dateStarted, format: settings.dateFormat, lenient: false, onChange: (iso) => { v.dateStarted = iso; } });
    const release = dateField(form, { label: t("form.releaseDate"), value: v.releaseDate, format: settings.dateFormat, lenient: true, onChange: (iso) => { v.releaseDate = iso; } });
    return [started, release];
}

/** The texts that differ between adding and editing. */
function textsFor(purpose: "add" | "edit") {
    return purpose === "add"
        ? { submit: t("add.submit"), emptyName: t("add.emptyName"), anyway: (name: string) => t("add.addAnyway", { name }) }
        : { submit: t("edit.saveChanges"), emptyName: t("edit.emptyName"), anyway: (name: string) => t("edit.saveAnyway", { name }) };
}

/**
 * Mounts the form into `host`. A title is required, the owner's check must pass, and a name another entry has asks
 * once. The draft handed to `onSubmit` carries every field, the name, link and cover trimmed.
 */
export function mountReadingForm<D extends ReadingDraft>(host: HTMLElement, opts: ReadingFormOptions<D>, body: ReadingFormBody<D>): FormHandle {
    const v: D = { ...opts.initial, author: [...opts.initial.author], category: [...opts.initial.category], platform: [...opts.initial.platform] };
    const texts = textsFor(opts.purpose);
    const form = formRoot(host, opts.phone);
    renderIdentity(form, v, opts, body, () => guard.reset());
    let changed = (): void => undefined;
    const check = body.fields(form, v, () => changed());
    const { lockRule } = opts;
    // adding without a rule (by hand, or no source totals) shows no lock; editing always does
    if (lockRule || opts.purpose === "edit") changed = renderLock(form, v, body.lock, () => (lockRule ? lockRule(v) : false));
    const dates = renderDetails(form, v, opts.settings);
    if (opts.purpose === "edit") body.sourceIds(form, v);
    const guard = submitSection(form, {
        submitLabel: texts.submit,
        ...(opts.onCancel ? { onCancel: opts.onCancel } : {}),
        save: async (g, again) => {
            const name = v.name.trim();
            if (!name) {
                new Notice(texts.emptyName);
                return;
            }
            const checked = check ? check(v) : v;
            if (!checked) return;
            if (!g.pass(opts.nameTaken(name), texts.anyway(name), again)) return;
            await opts.onSubmit({ ...checked, name, url: v.url.trim(), cover: v.cover.trim() });
        },
    });
    return {
        destroy: () => {
            for (const d of dates) d.destroy();
            host.empty();
        },
    };
}
