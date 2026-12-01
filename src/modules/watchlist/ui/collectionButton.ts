// The collection button in the footer of a film's detail view: how many parts of its TMDB collection the
// library lacks, and the way into the collection dialog.

import { Notice, setIcon, setTooltip } from "obsidian";
import type { TmdbCollection } from "../../../shared/api/tmdbApi";
import { t } from "../../../shared/i18n";
import { countMissing, matchCollection } from "../domain/collectionMatch";
import type { WatchEntry } from "../domain/model";
import { idsOf } from "../domain/sourceKey";
import type { DetailCollections } from "./detailContext";

export type CollectionButtonState = { kind: "nokey" } | { kind: "loading" } | { kind: "none" } | { kind: "found"; name: string; missing: number };

/**
 * Draws the button into `host`; nothing while loading or without a collection. Without a TMDB key it looks disabled
 * but still takes a click or tap, which tells why in a notice (a phone has no tooltips) and never opens the dialog.
 */
export function renderCollectionButton(host: HTMLElement, state: CollectionButtonState, onOpen: () => void): void {
    host.empty();
    if (state.kind === "loading" || state.kind === "none") return;
    const missing = state.kind === "found" ? state.missing : 0;
    const button = host.createEl("button", { cls: "hoard-collection-button", attr: { type: "button" } });
    setIcon(button.createSpan({ cls: "hoard-collection-button__icon" }), "layers");
    button.createSpan({ cls: "hoard-collection-button__label", text: missing > 0 ? t("detail.collection.buttonMissing", { count: missing }) : t("detail.collection.button") });
    // phone: the label gives way to the icon; the count stays beside it, painted by the stylesheet from this attribute
    if (missing > 0) button.createSpan({ cls: "hoard-collection-button__count", attr: { "data-missing": String(missing) } });
    button.toggleClass("has-missing", missing > 0);
    let tip: string;
    if (state.kind === "nokey") {
        tip = t("detail.collection.noKey");
        button.setAttribute("aria-disabled", "true");
        button.addEventListener("click", () => new Notice(tip));
    } else {
        tip = missing > 0 ? t("detail.collection.tipMissing", { name: state.name, count: missing }) : t("detail.collection.tipComplete", { name: state.name });
        button.addEventListener("click", onOpen);
    }
    button.setAttribute("aria-label", tip);
    setTooltip(button, tip);
}

/** The mounted button; `recount` follows a changed library. */
export interface CollectionButton {
    recount(): void;
    destroy(): void;
}

const NOTHING: CollectionButton = { recount: () => undefined, destroy: () => undefined };

/**
 * Films only. Without a TMDB key every film shows the disabled button; with one, a film with a source id asks for
 * its collection and shows the button once one is found. A failed request shows nothing and says nothing.
 * `closeDetail` closes the detail view the button sits in; the dialog uses it before it opens another one.
 */
export function mountCollectionButton(
    host: HTMLElement,
    entry: WatchEntry,
    movies: () => readonly WatchEntry[],
    collections: DetailCollections,
    closeDetail: () => void,
): CollectionButton {
    if (entry.type !== "Movie") return NOTHING;
    if (!collections.hasKey()) {
        renderCollectionButton(host, { kind: "nokey" }, () => undefined);
        return NOTHING;
    }
    const ids = idsOf(entry);
    if (!ids.tmdbId && !ids.imdbId) return NOTHING;
    let found: TmdbCollection | null = null;
    let gone = false;
    const paint = (): void => {
        if (!found) return;
        const collection = found;
        const missing = countMissing(matchCollection(collection.parts, movies()));
        renderCollectionButton(host, { kind: "found", name: collection.name, missing }, () => collections.open(collection, closeDetail));
    };
    renderCollectionButton(host, { kind: "loading" }, () => undefined);
    collections
        .find(entry)
        .then((result) => {
            if (gone || result.status !== "found") return;
            found = result.value;
            paint();
        })
        .catch((e: unknown) => console.error("[Hoard] could not look up the collection", e));
    return {
        recount: paint,
        destroy: () => {
            gone = true;
        },
    };
}
