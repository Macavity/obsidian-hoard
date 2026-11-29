import { type App, Platform } from "obsidian";
import { confirmAction } from "../../design-system/ConfirmModal";
import { toggleFavorite } from "../../design-system/favoriteToggle";
import type { DetailGaps } from "../../design-system/GapIcons";
import type { ListBulk } from "../../design-system/listBulk";
import { type ListEntry, type ListGaps, ListTab, type ListTabSpec } from "../../design-system/ListTab";
import type { ReadingDetailActions } from "../../design-system/ReadingDetailModal";
import { openSearchHelp, type SearchHelpField, type SearchHelpTexts } from "../../design-system/SearchHelpModal";
import { openShelfCustomize, type ShelfCustomizeOptions } from "../../design-system/ShelfCustomizeModal";
import type { EntryBase } from "../../shared/domain/entry";
import type { ViewTab } from "../../design-system/ViewTabs";
import { t } from "../../shared/i18n";
import { confirmBulkDelete } from "./owners";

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

/** The detail view's actions every owner has. */
export interface EntryDetailActions<E> {
    openEdit(id: string): void;
    openNote(id: string): boolean;
    toggleFavorite(id: string): void;
    confirmRemove(name: string): Promise<boolean>;
    remove(id: string): Promise<void>;
    authorOf(e: E): readonly string[];
}

/** The detail view's actions every owner has: edit, the note, the favourite, removing after the question, the authors shown. */
export function entryDetailActions<E extends EntryBase>(
    app: App,
    entries: { get(id: string): E | undefined },
    writer: { saveQuiet(before: E, after: E): Promise<{ ok: boolean }>; remove(id: string): Promise<void> },
    links: { openEdit(id: string): void; openNote(id: string): boolean },
    authorOf: (e: E) => readonly string[],
): EntryDetailActions<E> {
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

/**
 * An owner's list tab in the Hoard view: `bulkOf` gets the question before a delete and the clock, `specOf` the bulk
 * actions it made; `gaps` adds the icons of the owner's missing data to the toolbar.
 */
export function listViewTab<E extends ListEntry, R extends { id: string }>(
    app: App,
    tab: Omit<ViewTab, "mount">,
    bulkOf: (confirmDelete: ListBulk["confirmDelete"], now: () => Date) => ListBulk,
    specOf: (bulk: ListBulk) => ListTabSpec<E, R>,
    gaps?: ListGaps,
): ViewTab {
    const bulk = bulkOf((count, hidden) => confirmBulkDelete(app, count, hidden), () => new Date());
    return { ...tab, mount: (host) => new ListTab(host, { ...specOf(bulk), ...(gaps ? { gaps } : {}) }, () => Platform.isPhone) };
}

/**
 * The openers of an owner's tab around its detail view: `showDetail` opens it with the shared actions, the authors
 * shown and, with sources, `detailSources` (its sources section and the cached authors); see `entryOpeners`. `gaps`,
 * asked each time a detail view opens, gives it the icons of the entry's missing data.
 */
export function detailOpeners<E extends EntryBase>(
    app: App,
    owner: {
        entries: Parameters<typeof entryDetailActions<E>>[1];
        writer: Parameters<typeof entryDetailActions<E>>[2];
        authorOf(e: E): readonly string[];
    },
    links: { openEdit(id: string): void; openNote(id: string): boolean },
    showDetail: (id: string, actions: ReadingDetailActions<E>) => void,
    detailSources: Pick<ReadingDetailActions<E>, "authorOf" | "publisherOf" | "sources" | "onSourcesChange"> | undefined,
    sources?: { refresh: { refreshDue(id: string): void } },
    openAdd?: () => void,
    gaps?: () => DetailGaps | undefined,
): ReturnType<typeof entryOpeners> {
    const actions: ReadingDetailActions<E> = { ...entryDetailActions(app, owner.entries, owner.writer, links, (e) => owner.authorOf(e)), ...detailSources };
    const withGaps = (): ReadingDetailActions<E> => {
        const shown = gaps?.();
        return shown ? { ...actions, gaps: shown } : actions;
    };
    return entryOpeners(app, { showDetail: (id) => showDetail(id, withGaps()), openEdit: (id) => links.openEdit(id), toggleFavorite: (id) => actions.toggleFavorite(id) }, sources, openAdd);
}
