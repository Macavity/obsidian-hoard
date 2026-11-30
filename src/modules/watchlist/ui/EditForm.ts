// The edit form: master data of one entry. Status, priority, rating, notes and dates stay in the detail view.

import { Notice } from "obsidian";
import { choiceField, numberField, textAreaField, textField } from "../../../design-system/FormRows";
import { t } from "../../../shared/i18n";
import { seasonEditDeviates } from "../domain/seasonsLock";
import type { EntryEdit } from "../domain/entryEdit";
import type { WatchEntry, WatchType } from "../domain/model";
import { formatSeasonLines, parseSeasonLines } from "../domain/seasonText";
import { type FormHandle, formRoot, submitSection } from "../../../design-system/FormShell";
import type { ReadonlySettings } from "../../settings/exports";
import { platformField } from "../../../design-system/PlatformField";
import { type SeasonsLockField, seasonsLockField } from "./seasonsLockField";
import { categoryField, typeOf, typeOptions } from "./entryFormFields";

export interface EditFormOptions {
    /** The entry as the form opens; the fields start from it, and only what differs from it is handed on. */
    entry: WatchEntry;
    phone: boolean;
    /** True when another entry already has this name. */
    nameTaken(name: string): boolean;
    /** Every category the watchlist uses, offered while typing one. */
    categories: () => readonly string[];
    /** The platforms of the settings, read when the form opens. */
    platforms: ReadonlySettings["watchPlatforms"];
    /** Saves the changed fields; the form stays usable when it throws. */
    onSave: (edit: EntryEdit) => Promise<void>;
    onCancel: () => void;
}

/** The values in the fields. */
interface Values {
    name: string;
    type: WatchType;
    runtime: number;
    url: string;
    cover: string;
    category: string[];
    platform: string[];
    trailer: string;
    seasonsText: string;
    seasonsLocked: boolean;
}

const SEASONS_PLACEHOLDER = "Season 1: 12\nSeason 2: 13 (5,8,33-37)";

/** Only the fields whose value differs from the entry the form opened with. */
function changes(e: WatchEntry, v: Values, initialText: string): EntryEdit {
    const edit: EntryEdit = {};
    const name = v.name.trim();
    if (name !== e.name) edit.name = name;
    if (v.type !== e.type) edit.type = v.type;
    if (v.runtime !== e.runtime) edit.runtime = v.runtime;
    if (v.url.trim() !== e.url) edit.url = v.url.trim();
    if (v.cover.trim() !== e.cover) edit.cover = v.cover.trim();
    if (v.category.join("\n") !== e.category.join("\n")) edit.category = v.category;
    if (v.platform.join("\n") !== e.platform.join("\n")) edit.platform = v.platform;
    if (v.trailer.trim() !== e.trailer) edit.trailer = v.trailer.trim();
    if (v.seasonsText !== initialText) edit.seasons = parseSeasonLines(v.seasonsText);
    if (v.seasonsLocked !== e.seasonsLocked) edit.seasonsLocked = v.seasonsLocked;
    return edit;
}

/** "Total episodes: 60 · 7 to skip": the sum of the seasons text, never typed in. */
function totalText(text: string): string {
    const lines = parseSeasonLines(text);
    const total = lines.reduce((n, s) => n + s.episodes, 0);
    const skipped = lines.reduce((n, s) => n + s.skipped.length, 0);
    return skipped > 0 ? t("edit.totalPreviewSkip", { total, skipped }) : t("edit.totalPreview", { total });
}

/** A film has no seasons: the section is hidden while the type is Movie. */
const hideForFilm = (section: HTMLElement, type: WatchType): void => section.toggleClass("hoard-form__seasons--hidden", type === "Movie");

/** The seasons text with its running total and the format help; shown for series and anime only. */
function renderSeasons(form: HTMLElement, v: Values, e: WatchEntry): HTMLElement {
    const section = form.createDiv({ cls: "hoard-form__seasons" });
    let total: HTMLElement | null = null;
    let lock: SeasonsLockField | null = null;
    textAreaField(section, {
        label: t("edit.seasons"),
        value: v.seasonsText,
        rows: 4,
        placeholder: SEASONS_PLACEHOLDER,
        onInput: (text) => {
            v.seasonsText = text;
            total?.setText(totalText(text));
            lock?.follow(seasonEditDeviates(e.seasons, parseSeasonLines(text)));
        },
    });
    total = section.createDiv({ cls: "hoard-form__total", text: totalText(v.seasonsText) });
    for (const key of ["edit.formatHelp", "edit.skipHelp", "edit.dateHelp"] as const) section.createDiv({ cls: "hoard-form__help", text: t(key) });
    lock = seasonsLockField(section, v.seasonsLocked, (on) => { v.seasonsLocked = on; });
    hideForFilm(section, v.type);
    return section;
}

/**
 * Mounts the edit form into `host`: title, type, categories, duration, link, cover and trailer address and, for series
 * and anime, the seasons text. An empty title is refused with a notice; a name another entry has asks once (R3, R4).
 */
export function mountEditForm(host: HTMLElement, opts: EditFormOptions): FormHandle {
    const e = opts.entry;
    const initialText = formatSeasonLines(e.seasons);
    const v: Values = { name: e.name, type: e.type, runtime: e.runtime, url: e.url, cover: e.cover, category: [...e.category], platform: [...e.platform], trailer: e.trailer, seasonsText: initialText, seasonsLocked: e.seasonsLocked };
    const form = formRoot(host, opts.phone);
    textField(form, {
        label: t("form.title"),
        value: v.name,
        placeholder: t("form.titlePlaceholder"),
        onInput: (name) => {
            v.name = name;
            guard.reset();
        },
    });
    let seasons: HTMLElement | null = null;
    choiceField(form, {
        label: t("form.type"),
        options: typeOptions(),
        value: v.type,
        onChange: (value) => {
            v.type = typeOf(value) ?? v.type;
            if (seasons) hideForFilm(seasons, v.type);
        },
    });
    categoryField(form, { values: v.category, suggestions: opts.categories, onChange: (values) => { v.category = values; } });
    platformField(form, { values: v.platform, platforms: opts.platforms, onChange: (values) => { v.platform = values; } });
    numberField(form, { label: t("form.runtime"), value: v.runtime, placeholder: "24", onInput: (n) => { v.runtime = n; } });
    textField(form, { label: t("form.externalLink"), value: v.url, inputType: "url", placeholder: "https://example.com", onInput: (url) => { v.url = url; } });
    textField(form, {
        label: t("edit.coverUrl"),
        desc: t("edit.coverHelp"),
        value: v.cover,
        inputType: "url",
        placeholder: "https://example.com/poster.jpg",
        onInput: (cover) => { v.cover = cover; },
    });
    // the user's own link wins over the fetched one; only an https link is ever opened
    textField(form, {
        label: t("edit.trailerUrl"),
        desc: t("edit.trailerHelp"),
        value: v.trailer,
        inputType: "url",
        placeholder: "https://www.youtube.com/watch?v=…",
        onInput: (trailer) => { v.trailer = trailer; },
    });
    seasons = renderSeasons(form, v, e);
    const guard = submitSection(form, {
        submitLabel: t("edit.saveChanges"),
        onCancel: opts.onCancel,
        save: async (g, again) => {
            const name = v.name.trim();
            if (!name) {
                new Notice(t("edit.emptyName"));
                return;
            }
            if (!g.pass(opts.nameTaken(name), t("edit.saveAnyway", { name }), again)) return;
            await opts.onSave(changes(e, v, initialText));
        },
    });
    return { destroy: () => host.empty() };
}
