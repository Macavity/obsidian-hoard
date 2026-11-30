// The comic form: adds a comic by hand (step 2 of the add dialog) and edits one. The reading form of the design system
// with whether chapters or volumes are tracked and their counters as the comics' own fields; an edit also shows the
// source ids.

import { type ChoiceOption, choiceField, numberField, ruleToggleField, textField } from "../../../design-system/FormRows";
import type { FormHandle } from "../../../design-system/FormShell";
import { mountReadingForm, type ReadingFormOptions } from "../../../design-system/ReadingForm";
import { t } from "../../../shared/i18n";
import type { ReadonlySettings } from "../../settings/exports";
import type { ComicDraft } from "../domain/newComic";
import type { TrackingMode } from "../domain/progress";
import { comicStatuses } from "./statuses";

/** The settings the comic form reads. */
export type ComicFormSettings = Pick<ReadonlySettings, "ratingTiers" | "halfStarRatings" | "dateFormat" | "readPlatforms">;

export type ComicFormOptions = ReadingFormOptions<ComicDraft>;

const HIDDEN = "hoard-form__row--hidden";

const rowOf = (input: HTMLElement): HTMLElement => input.closest<HTMLElement>(".hoard-form__row") ?? input;

function modeOptions(): ChoiceOption[] {
    return [
        { value: "chapters", label: t("comics.form.modeChapters") },
        { value: "volumes", label: t("comics.form.modeVolumes") },
    ];
}

const modeOf = (value: string): TrackingMode => (value === "volumes" ? "volumes" : "chapters");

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
 * The "keep as they are" row. The rule switches it on while the draft deviates and back off when it no longer does;
 * a manual off waits until the deviation went away and came back. Returns the hook to call after a counter changed.
 */
function renderTotalsLock(form: HTMLElement, v: ComicDraft, rule: (draft: ComicDraft) => boolean): () => void {
    const toggle = ruleToggleField(form, {
        label: t("comics.form.totalsLocked"),
        desc: t("comics.form.totalsLockedHelp"),
        value: v.totalsLocked,
        onChange: (on) => { v.totalsLocked = on; },
    });
    return () => toggle.follow(rule(v));
}

function renderSourceIds(form: HTMLElement, v: ComicDraft): void {
    numberField(form, { label: t("comics.form.malId"), value: v.malId, onInput: (n) => { v.malId = n; } });
    numberField(form, { label: t("comics.form.comicVineId"), value: v.comicVineId, onInput: (n) => { v.comicVineId = n; } });
    textField(form, { label: t("comics.form.wikidataId"), value: v.wikidataId, placeholder: "Q…", onInput: (id) => { v.wikidataId = id.trim(); } });
}

/** Mounts the comic form into `host`: the mode choice swaps the counters; see `mountReadingForm` for the rest. */
export function mountComicForm(host: HTMLElement, opts: ComicFormOptions): FormHandle {
    return mountReadingForm(host, opts, {
        statuses: comicStatuses,
        author: { label: t("comics.form.author"), placeholder: t("comics.form.authorPlaceholder") },
        fields: (form, v) => {
            let onProgress = (): void => undefined;
            renderProgress(form, v, () => onProgress());
            if (opts.lockRule || opts.purpose === "edit") onProgress = renderTotalsLock(form, v, opts.lockRule ?? (() => false));
            return undefined;
        },
        sourceIds: renderSourceIds,
    });
}
