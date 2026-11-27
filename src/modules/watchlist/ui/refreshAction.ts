// A refresh the user asked for (a button in the detail view, the card menu): one notice per result, and the
// busy state of its button, which survives a repaint while the request runs.

import { isRunning, runWithNotice, setBusy } from "../../../design-system/refreshRun";
import { t, type TranslationKey } from "../../../shared/i18n";
import type { RefreshField, RefreshOutcome } from "../services/SourceRefreshService";

/** The notice for a hit, per field; none for a trailer, whose button turns red instead. */
const FOUND: Record<RefreshField, TranslationKey | null> = {
    poster: "detail.refresh.posterFound",
    rating: "detail.refresh.ratingFound",
    credits: "detail.refresh.creditsFound",
    trailer: null,
};

const NOT_FOUND: Record<RefreshField, TranslationKey> = {
    poster: "detail.refresh.posterNotFound",
    rating: "detail.refresh.ratingNotFound",
    credits: "detail.refresh.creditsNotFound",
    trailer: "detail.refresh.trailerNotFound",
};

const OTHER: Record<Exclude<RefreshOutcome, "found" | "notfound">, TranslationKey> = {
    failed: "detail.refresh.failed",
    nokey: "detail.refresh.nokey",
    noid: "detail.refresh.noid",
};

function messageOf(field: RefreshField, outcome: RefreshOutcome): TranslationKey | null {
    if (outcome === "found") return FOUND[field];
    if (outcome === "notfound") return NOT_FOUND[field];
    return OTHER[outcome];
}

const keyOf = (id: string, field: RefreshField): string => `${id}\n${field}`;

export { setBusy };

/** True while a refresh of `field` for entry `id` runs, so a repainted button shows it busy. */
export function isRefreshing(id: string, field: RefreshField): boolean {
    return isRunning(keyOf(id, field));
}

/** Runs the refresh once at a time per entry and field, and says how it went; a throw counts as a failed request. */
export function refreshWithNotice(id: string, field: RefreshField, run: () => Promise<RefreshOutcome>): Promise<RefreshOutcome> {
    return runWithNotice(keyOf(id, field), run, "failed", (outcome) => {
        const key = messageOf(field, outcome);
        return key ? t(key) : null;
    });
}
