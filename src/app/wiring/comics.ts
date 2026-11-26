import { type App, Platform } from "obsidian";
import { confirmAction } from "../../design-system/ConfirmModal";
import { toggleFavorite } from "../../design-system/favoriteToggle";
import { ListTab } from "../../design-system/ListTab";
import { openSearchHelp } from "../../design-system/SearchHelpModal";
import { openShelfCustomize } from "../../design-system/ShelfCustomizeModal";
import type { ViewTab } from "../../design-system/ViewTabs";
import { type ComicsRead, ComicsReader } from "../../modules/comics/services/comicsReader";
import { type ComicsWrite, ComicsWriter } from "../../modules/comics/services/comicsWriter";
import { ComicDetailModal, type ComicDetailActions, type ComicDetailSettings, type ComicDetailWrite } from "../../modules/comics/ui/ComicDetailModal";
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

/**
 * The comics' tab of the Hoard view. A card opens the detail view, which has no Edit button yet and no sources
 * section; there is no "+" either. The favourite toggle saves through the writer, the selection's delete and status go
 * through the writer after the question. `openNote` opens a note in the editor, false when it is gone.
 */
export function comicsViewTab(
    app: App,
    entries: ComicsRead,
    writer: Pick<ComicsWrite, "save" | "saveQuiet" | "remove"> & ComicDetailWrite,
    settings: SettingsRead<ComicsTabSettings & ComicDetailSettings>,
    state: ListStateStore,
    openNote: (id: string) => boolean,
): ViewTab {
    const now = (): Date => new Date();
    const actions: ComicDetailActions = {
        openNote,
        toggleFavorite: (id) => toggleFavorite(id, entries, writer, now),
        confirmRemove: (name) =>
            confirmAction(app, { title: t("detail.removeConfirm.title"), body: t("detail.removeConfirm.body", { name }), confirmLabel: t("detail.removeConfirm.button") }),
        remove: (id) => writer.remove(id),
        authorOf: (e) => e.author,
    };
    const openers: ComicsOpeners = {
        openDetail: (id) => new ComicDetailModal(app, id, entries, writer, settings, actions, isPhone).open(),
        toggleFavorite: (id) => actions.toggleFavorite(id),
        openSearchHelp: (texts, fields) => openSearchHelp(app, texts, fields),
        openShelfCustomize: (opts) => openShelfCustomize(app, opts),
    };
    const bulk = comicsBulk(entries, writer, (count, hidden) => confirmBulkDelete(app, count, hidden), now);
    return {
        id: "comics",
        label: t("app.tabs.comics"),
        icon: "book-open",
        mount: (host) => new ListTab(host, comicsTabSpec(entries, settings, openers, state, bulk), isPhone),
    };
}
