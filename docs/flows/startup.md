---
type: Flow
title: Startup and unload
description: What happens between onload and a usable Hoard view, what each wiring file builds, how a failed start degrades, and what unload does.
source:
  - src/app/main.ts
  - src/app/wiring/compose.ts
  - src/app/wiring/settings.ts
  - src/app/wiring/owners.ts
  - src/app/wiring/sources.ts
  - src/app/wiring/comicSources.ts
  - src/app/wiring/hoardView.ts
  - src/app/wiring/bulkRun.ts
  - src/app/HoardView.ts
  - src/app/notices.ts
  - src/app/wiring/books.ts
  - src/app/wiring/bookSources.ts
  - src/app/wiring/ownerViews.ts
source_commit: 1baa9b72a345569ddf7ca70d277741dd3b924ce2
---

# Startup and unload

`src/app/main.ts` is the lifecycle shell; `src/app/wiring/compose.ts` is the composition root
([overview](../architecture/overview.md)). All construction happens in `start()` of `compose.ts`.

```mermaid
sequenceDiagram
    participant O as Obsidian
    participant M as main.ts
    participant C as compose.ts
    participant S as wiring/settings.ts
    participant W as wiring (owners, sources)
    participant V as wiring/hoardView.ts
    O->>M: onload()
    M->>M: setLanguage(getLanguage())
    M->>C: compose(plugin)
    C-->>M: Composition { unload }
    O->>C: onLayoutReady → start(plugin)
    C->>S: startSettings() → detect root, load base
    C->>S: registerSettingsTab(lazy actions)
    C->>C: LocalStore.load()
    C->>W: wireWatchlist, wireSources, tryWireComics, tryWireBooks
    C->>W: bulk actions, skill install, add dialog, openers
    C->>V: registerHoardView(tabs)
    C->>W: reader.start() per owner
    O->>M: onunload()
    M->>C: unload(): stop sources, flush writers, settings.unload()
```

## Order in `start()`

`onload` does two things synchronously: `setLanguage` (first, so every registered text is translated) and
`compose(this)`. `compose` only registers `start` on `workspace.onLayoutReady`: nothing reads the vault before its
index is complete.

1. `startSettings` (`wiring/settings.ts`): `detectBase`, `VaultLayout.fromBasePath`, `SharedConfigStore`, `SettingsService`;
   loads the settings, corrects the base's folder filter, creates root and type folders when `autoCreateFolders`
   is on, starts watching the base. Without a base nothing is created (see [storage](../architecture/storage.md)).
2. `registerSettingsTab` at once, with lazy actions (`lazySourcesActions`, `lazyMaintenanceActions`,
   `lazyAgentActions`) that read variables filled in later. A failure further down still leaves a settings tab.
3. `showBaseFilterMissing` when the base exists without a folder filter.
4. `new LocalStore(plugin)`, `load()`; `showNewerLocalData` when the data file belongs to a newer version.
5. `wireWatchlist` → reader and writer; the writer is started, the reader not yet.
6. `wireSources` → secrets, the watchlist's cache, gateway and refresh service.
7. `tryWireComics` → the comics' reader, writer and sources, or `null`; `tryWireBooks` the same for the books.
8. `sources.syncKeys()`, not awaited.
9. `refreshAllAction` and `fillGapsAction` over the owners; the lazy sources and maintenance actions are filled. Per owner `gapsWiring` (in `compose.ts`) builds the missing-data UI: the tab's icons, the detail view's icons and one `ownerFillAction`.
10. `createSkillInstall` (agent skills); the lazy agent actions are filled.
11. Add owners (finder and creator paired by `addOwner`), `addDialog`, then the openers and tabs of both owners.
12. `registerHoardView`: view, ribbon icon, commands `open-panel` and `add-title`.
13. `startReading`: `reader.start()` per owner.

## What each wiring file builds

| File | Builds |
| --- | --- |
| `compose.ts` | `compose`, `start`, the fallbacks `registerEmptyView` and `emptyComicsTab`, `tryWireComics`, `startReading`. |
| `settings.ts` | `startSettings` → `SettingsWiring` (`settings`, `store`, `layout()`, `onRootChanged`, `filterMissing`, `unload`); the lazy action wrappers; `registerSettingsTab`. Adopting a synced base (`adopt`) swaps the layout, reloads the settings and emits `onRootChanged`. |
| `owners.ts` | `wireOwner`: constructs an owner's `Reader` and `Writer` on the layout, starts the writer, registers `reader.stop()`, `writer.stop()` and a rescan on `onRootChanged` as plugin cleanups; the writer's `ensureBase` is `settings.store.ensureBase()`. Also `confirmBulkDelete`, `openNote`. |
| `watchlist.ts` | `wireWatchlist`; `watchlistBulkOwner`; `watchlistAddOwner`; `watchlistOpeners` (detail, edit, collection); `tabBulk`; `listCredits`; `createTabSearch`; `watchlistViewTab`. See [watchlist](../modules/watchlist.md). |
| `comics.ts` | `wireComics`; `comicsBulkOwner`; `comicsAddOwner`; `comicsOpeners`; `comicsViewTab`. See [comics](../modules/comics.md). |
| `books.ts`, `bookSources.ts`, `ownerViews.ts` | `wireBooks`, `booksBulkOwner`, `booksAddOwner`, `booksOpeners`, `booksViewTab`; `wireBookSources`: `BookSourceCache`, `BookGateway`, `BookRefreshService` with its own `ApiCheckQueue`. `ownerViews.ts`: the openers, cached tab sources and list tab that comics and books share (with the optional gaps of the detail view and the tab; books pass none). See [books](../modules/books.md). |
| `sources.ts` | `wireSources`: `SecretNames`, `SecretStore`, `SourceCache`, the Tenrai throttle (`tenraiPace`), `SourceGateway`, `ApiCheckQueue`, `SourceRefreshService`, `syncKeys`, the settings tab's key actions and tests. `obsidianHttp`: the `requestUrl` transport of every API client. See [source-refresh](source-refresh.md), [shared-api](../modules/shared-api.md). |
| `comicSources.ts` | `wireComicSources`: `ComicSourceCache`, `ComicGateway`, `ComicRefreshService` with its own `ApiCheckQueue`; `testComicVine` for the settings tab. |
| `addDialog.ts` | `addDialog`: returns the function that opens the one `AddWizardModal` with all add owners; `kindOfTab` puts the open tab's kind on top. See [add-title](add-title.md). |
| `refreshAllAction.ts` | "Refresh all titles" (`refreshAllAction`), "Fetch missing source data" (`fillGapsAction`, every owner) and a tab's "Fetch again" (`ownerFillAction`, one owner, optionally given ids) over `RefreshOwner`s: confirm, progress notice with Cancel, result notice (for the fill runs the gaps filled, per `diffGaps`). |
| `gapsSpec.ts` | The missing-data UI on the wiring side: `gapsTexts`, `gapsModalSpec`, `listGaps` (tab icons), `detailGaps` (one entry; its fill refreshes at once), `ownerGaps`, `debouncedChanges` (entries, cache and key changes, 150 ms). |
| `bulkRun.ts` | `oneRunAtATime` (never a second run; no run after unload), `byId` (id → owner). |
| `seasonFolds.ts` | `storedSeasonFolds`: collapsed seasons per entry in `LocalStore`. |
| `hoardView.ts` | `registerHoardView`: registers `HoardView`, the ribbon icon and both commands. |

Cross-wiring worth knowing:

- The comics use the watchlist's sources wiring for their keys (`sources.keys()`) and share its `tenraiPace`, so
  every Tenrai request of the plugin goes through one throttle. `sources.onKeysChanged` resets the comics' cache and, as `keyChanges`, repaints the missing-data icons (which gaps are fillable depends on the keys).
- The add dialog is built before the openers and asks for them only when something was added; the openers get
  `() => addTitle()` for "+".
- The `add-title` command opens the view, then the dialog with the kind of the tab open last (`openTabId(local)`).

## The view

`HoardView` (`src/app/HoardView.ts`, type `hoard-view`, icon `tv`) is an `ItemView` that renders the tabs with
`renderViewTabs` from the design system and keeps the open tab in `LocalStore` under `tab`. `openHoardView` reveals
an existing leaf or opens one new tab: there is never a second view. A tab is a `ViewTab` built by the owner's
wiring ([design-system](../modules/design-system.md)).

## Failure fallbacks

| What fails | Result |
| --- | --- |
| Anything in `start()` outside the cases below | Logged, `showLoadFailed`, then `registerEmptyView`: the view, ribbon and commands exist with both tabs empty on the default settings; "+" and "Add title" repeat the notice. The settings tab exists if step 2 was reached, with whatever lazy actions were filled. If the view type was already registered, the second registration fails and is only logged. |
| `tryWireComics` throws | Logged, `showLoadFailed`, comics are `null`: the watchlist works, the comics tab is `emptyComicsTab` (no entries, a writer that saves nothing, list state in memory), bulk runs and the add dialog leave the comics out, the Comic Vine test fails. |
| `tryWireBooks` throws | Logged, `showLoadFailed`, books are `null`: the other owners work, the books tab is `emptyBooksTab`, bulk runs and the add dialog leave the books out. |
| `reader.start()` of an owner throws | Logged, one `showLoadFailed` for all; the other owner is still started and the view stays usable. |
| `syncKeys()` rejects | Logged only. |
| Plugin data of a newer version | `showNewerLocalData` (stays until dismissed); device state is not saved this session. |
| Base without folder filter | `showBaseFilterMissing`; start goes on. |

Storage reports codes, not text: `showStorageNotice` in `src/app/notices.ts` maps each `StorageNotice` to a
translation key and shows the `Notice`. The same file holds every other notice of `app`, including the progress
notice of the bulk runs.

## Unload

`onunload` cannot be awaited by Obsidian, so `composition.unload()` is started and its failure only logged. It
waits for `start()` and does nothing when the start failed or never ran. Order:

1. `stopSources()`: `sources.stop()`, the comics' and the books' `sources.stop()` (queued background fetches are dropped),
   `refreshAll.stop()`, `fillGaps.stop()` and each owner's fill run (a run ends after the entry in flight), `skills.stop()`.
2. `flush()` of the writers of the watchlist, comics and books, in parallel: queued edits are written.
3. `settings.unload()`: stops watching the base, then saves a pending debounced settings change.

What was registered on the plugin (`registerView`, `addCommand`, `addRibbonIcon`, `addSettingTab`, `registerEvent`,
and the `plugin.register` cleanups from `wireOwner`) is removed by Obsidian itself.
