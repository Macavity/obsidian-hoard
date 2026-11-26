import { type App, Platform } from "obsidian";
import { confirmAction } from "../../design-system/ConfirmModal";
import { toggleFavorite } from "../../design-system/favoriteToggle";
import { ListTab } from "../../design-system/ListTab";
import { openSearchHelp } from "../../design-system/SearchHelpModal";
import { openShelfCustomize } from "../../design-system/ShelfCustomizeModal";
import type { ViewTab } from "../../design-system/ViewTabs";
import { type ComicsRead, ComicsReader } from "../../modules/comics/services/comicsReader";
import { type ComicsWrite, ComicsWriter } from "../../modules/comics/services/comicsWriter";
import type { AddProvider } from "../../modules/add/exports";
import { ComicDetailModal, type ComicDetailActions, type ComicDetailSettings, type ComicDetailWrite } from "../../modules/comics/ui/ComicDetailModal";
import { ComicEditModal } from "../../modules/comics/ui/ComicEditModal";
import type { ComicFormSettings } from "../../modules/comics/ui/ComicForm";
import { shownAuthor } from "../../modules/comics/domain/shown";
import { createComicsAddProvider } from "../../modules/comics/ui/comicsAddProvider";
import { type ComicsOpeners, type ComicsTabSettings, comicsBulk, comicsTabSpec } from "../../modules/comics/ui/comicsTab";
import type { SettingsRead } from "../../modules/settings/exports";
import { t } from "../../shared/i18n";
import type { ListStateStore } from "../../shared/listing/ListStateStore";
import type { Notify } from "../../shared/storage/storageTypes";
import { confirmBulkDelete, type OwnerHost, wireOwner } from "./owners";
import type { SettingsWiring } from "./settings";

export interface ComicsWiring {
    reader: ComicsReader;
    writer: ComicsWriter;
}

/** Builds and starts the comics reader and writer; see `wireOwner`. */
export function wireComics(plugin: OwnerHost, settings: Pick<SettingsWiring, "layout" | "onRootChanged" | "store">, notify: Notify): ComicsWiring {
    return wireOwner(plugin, settings, notify, { Reader: ComicsReader, Writer: ComicsWriter });
}

const isPhone = (): boolean => Platform.isPhone;

/** The comics' side of the add dialog, on the reader and the writer. */
export function comicsAddProvider(comics: ComicsWiring, settings: SettingsRead<ComicFormSettings>): AddProvider {
    return createComicsAddProvider({ entries: comics.reader, writer: comics.writer, settings, isPhone });
}

/**
 * Where a card, "+" and the detail view lead: the detail view of a comic with its Edit button, the edit form from there
 * and from the card menu, and `openAdd` for "+" (none: the tab has no "+"). The favourite toggle saves through the
 * writer. `openNote` opens a note in the editor, false when it is gone.
 */
export function comicsOpeners(
    app: App,
    entries: ComicsRead,
    writer: Pick<ComicsWrite, "save" | "saveQuiet" | "remove" | "flush" | "nameTaken"> & ComicDetailWrite,
    settings: SettingsRead<ComicsTabSettings & ComicDetailSettings & ComicFormSettings>,
    openNote: (id: string) => boolean,
    openAdd?: () => void,
): ComicsOpeners {
    const now = (): Date => new Date();
    const confirmLoseVolumes = (name: string): Promise<boolean> =>
        confirmAction(app, { title: t("comics.form.loseVolumes.title"), body: t("comics.form.loseVolumes.body", { name }), confirmLabel: t("comics.form.loseVolumes.button") });
    const openEdit = (id: string): void => new ComicEditModal(app, id, entries, writer, settings, isPhone, confirmLoseVolumes).open();
    const actions: ComicDetailActions = {
        openEdit,
        openNote,
        toggleFavorite: (id) => toggleFavorite(id, entries, writer, now),
        confirmRemove: (name) =>
            confirmAction(app, { title: t("detail.removeConfirm.title"), body: t("detail.removeConfirm.body", { name }), confirmLabel: t("detail.removeConfirm.button") }),
        remove: (id) => writer.remove(id),
        authorOf: (e) => shownAuthor(e),
    };
    return {
        openDetail: (id) => new ComicDetailModal(app, id, entries, writer, settings, actions, isPhone).open(),
        ...(openAdd ? { openAdd } : {}),
        openEdit,
        toggleFavorite: (id) => actions.toggleFavorite(id),
        openSearchHelp: (texts, fields) => openSearchHelp(app, texts, fields),
        openShelfCustomize: (opts) => openShelfCustomize(app, opts),
    };
}

/** The comics' tab of the Hoard view; the selection's delete and status go through the writer after the question. */
export function comicsViewTab(
    app: App,
    entries: ComicsRead,
    writer: Pick<ComicsWrite, "save" | "saveQuiet" | "remove">,
    settings: SettingsRead<ComicsTabSettings>,
    state: ListStateStore,
    openers: ComicsOpeners,
): ViewTab {
    const bulk = comicsBulk(entries, writer, (count, hidden) => confirmBulkDelete(app, count, hidden), () => new Date());
    return {
        id: "comics",
        label: t("app.tabs.comics"),
        icon: "book-open",
        mount: (host) => new ListTab(host, comicsTabSpec(entries, settings, openers, state, bulk), isPhone),
    };
}
