import type { App } from "obsidian";
import { confirmAction } from "../../design-system/ConfirmModal";
import { toggleFavorite } from "../../design-system/favoriteToggle";
import { openSearchHelp, type SearchHelpField, type SearchHelpTexts } from "../../design-system/SearchHelpModal";
import { openShelfCustomize, type ShelfCustomizeOptions } from "../../design-system/ShelfCustomizeModal";
import type { EntryBase } from "../../shared/domain/entry";
import { t } from "../../shared/i18n";

/** The slice of an owner's source cache and refresh its tab uses. */
export interface CachedSources<D, O> {
    cache: { get(key: string): D | undefined; onChange(cb: (key: string) => void): () => void };
    refresh: { queueCover(id: string): void; refreshCover(id: string): Promise<O> };
}

/** The tab's view of an owner's sources: the authors shown from the data cached under the entry's key, covers and the card's refresh. */
export function cachedTabSources<E, D, O>(
    sources: CachedSources<D, O>,
    keyOf: (e: E) => string | null,
    authorOf: (e: E, data: D | undefined) => string[],
): { authorOf(e: E): string[]; queueCover(id: string): void; refreshCover(id: string): Promise<O>; onChange(cb: () => void): () => void } {
    const dataOf = (e: E): D | undefined => {
        const key = keyOf(e);
        return key ? sources.cache.get(key) : undefined;
    };
    return {
        authorOf: (e) => authorOf(e, dataOf(e)),
        queueCover: (id) => sources.refresh.queueCover(id),
        refreshCover: (id) => sources.refresh.refreshCover(id),
        onChange: (cb) => sources.cache.onChange(() => cb()),
    };
}

/** The detail view's actions every owner has: edit, the note, the favourite, removing after the question, the authors shown. */
export function entryDetailActions<E extends EntryBase>(
    app: App,
    entries: { get(id: string): E | undefined },
    writer: { saveQuiet(before: E, after: E): Promise<{ ok: boolean }>; remove(id: string): Promise<void> },
    links: { openEdit(id: string): void; openNote(id: string): boolean },
    authorOf: (e: E) => readonly string[],
): {
    openEdit(id: string): void;
    openNote(id: string): boolean;
    toggleFavorite(id: string): void;
    confirmRemove(name: string): Promise<boolean>;
    remove(id: string): Promise<void>;
    authorOf(e: E): readonly string[];
} {
    const now = (): Date => new Date();
    return {
        openEdit: (id) => links.openEdit(id),
        openNote: (id) => links.openNote(id),
        toggleFavorite: (id) => toggleFavorite(id, entries, writer, now),
        confirmRemove: (name) =>
            confirmAction(app, { title: t("detail.removeConfirm.title"), body: t("detail.removeConfirm.body", { name }), confirmLabel: t("detail.removeConfirm.button") }),
        remove: (id) => writer.remove(id),
        authorOf,
    };
}

/**
 * Where a card, a row and the toolbar of an owner's tab lead: its detail view (opening it fetches what is due when the
 * owner has `sources`), its edit form and favourite, `openAdd` for "+" (none: no "+"), and the shared dialogs.
 */
export function entryOpeners(
    app: App,
    own: { showDetail(id: string): void; openEdit(id: string): void; toggleFavorite(id: string): void },
    sources?: { refresh: { refreshDue(id: string): void } },
    openAdd?: () => void,
): {
    openDetail(id: string): void;
    openAdd?: () => void;
    openEdit(id: string): void;
    toggleFavorite(id: string): void;
    openSearchHelp(texts: SearchHelpTexts, fields: readonly SearchHelpField[]): void;
    openShelfCustomize(opts: ShelfCustomizeOptions): void;
} {
    return {
        openDetail: (id) => {
            sources?.refresh.refreshDue(id);
            own.showDetail(id);
        },
        ...(openAdd ? { openAdd } : {}),
        openEdit: (id) => own.openEdit(id),
        toggleFavorite: (id) => own.toggleFavorite(id),
        openSearchHelp: (texts, fields) => openSearchHelp(app, texts, fields),
        openShelfCustomize: (opts) => openShelfCustomize(app, opts),
    };
}
