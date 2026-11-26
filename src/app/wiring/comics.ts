import { type App, Platform } from "obsidian";
import { toggleFavorite } from "../../design-system/favoriteToggle";
import { ListTab } from "../../design-system/ListTab";
import { openSearchHelp } from "../../design-system/SearchHelpModal";
import { openShelfCustomize } from "../../design-system/ShelfCustomizeModal";
import type { ViewTab } from "../../design-system/ViewTabs";
import { type ComicsRead, ComicsReader } from "../../modules/comics/services/comicsReader";
import { type ComicsWrite, ComicsWriter } from "../../modules/comics/services/comicsWriter";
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

/** Nothing to open yet: the detail view and the add dialog of the comics come later. */
const notYet = (): void => undefined;

/**
 * The comics' tab of the Hoard view. A card opens nothing yet, and there is neither "+" nor Edit; the favourite
 * toggle saves through the writer, the selection's delete and status go through the writer after the question.
 */
export function comicsViewTab(
    app: App,
    entries: ComicsRead,
    writer: Pick<ComicsWrite, "save" | "saveQuiet" | "remove">,
    settings: SettingsRead<ComicsTabSettings>,
    state: ListStateStore,
): ViewTab {
    const now = (): Date => new Date();
    const openers: ComicsOpeners = {
        openDetail: notYet,
        toggleFavorite: (id) => toggleFavorite(id, entries, writer, now),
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
