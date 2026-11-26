# Copy list

Which `src` files of the earlier version may be taken over. Everything not listed here is rewritten, with the earlier version as a behaviour reference.

## Rules

- **Origin.** A file may be copied if blame shows practically no third-party upstream lines. Code the owner wrote himself before the port counts as copyable.
- **Fit.** A clean file is still rewritten if it knows an old type or the old note format.
- **Copying means:** take the file, adapt imports and types to the new module cut, make it pass `strict`. No change of behaviour. Its test comes along and moves next to the source file.
- **Timing.** Nothing from `src` is copied in the technical framework task. A file arrives with the first feature task that needs it, and the spec of that task names it. A listed file no task asks for is never copied. This list permits; it does not order work.
- **Components.** Before a UI component is rewritten, check whether the feature needs it at all or whether an Obsidian standard control does the job. `VirtualScroller` is probably not needed. If a component is needed, look in `obsidian-improved-bases` first (`src/widgets/OptionPicker.ts`, `src/widgets/pickers.ts`), then write it new.
- **CSS.** No block copy. A copied component brings exactly its own rules; all other CSS is written with its feature.

## Copy

| Area | Files |
|---|---|
| `shared/i18n` | Engine only: `index.ts`, `labels.ts`, `dateNames.ts`, with tests and the lint rule that keeps storage free of i18n. English and German from the start. |
| `shared/storage` | `SecretStore`, `noteWrite`, `baseline`, `noteBody`, `VaultLayout`, `baseFile`, `SharedConfigStore` (the last three adapted to Type folders) |
| `shared/api` | `apiError`, `lookup`, `apiSources`, `apiCheckQueue`, `httpsUrl`. `cinemetaApi` too. `apiSources` is not taken over: it knows only an active source, which no longer exists. |
| `shared/services` | `changeSignal`, `changeListeners` |
| `shared/domain` | `read`, `deepReadonly`, `filterCriteria`, `listOrder`, `imdb`. `sharedHelpers` is copied but split by topic into `shared/util`. |
| `modules/add` | All of it. |
| `design-system` | `IconButton`, `SectionedResults`, `detailFrame`, `filterDraft`, `gridWindow`, `rowWindow`, `typeBadge` |

## Packages

The copied files form four packages. Each comes over in one go with the feature task that first needs it (see `feature-tasks.md`).

| Package | Files | Effort |
|---|---|---|
| Storage | `SecretStore`, `noteWrite`, `baseline`, `noteBody`, `VaultLayout`, `baseFile`, `SharedConfigStore`, `read`, `sharedHelpers` | Mostly copy plus new types in place of `storageTypes` |
| API | `apiError`, `lookup`, `apiCheckQueue`, `httpsUrl`, `cinemetaApi` | `cinemetaApi` depends on the old `ApiService` and needs real adaptation |
| Add dialog | `modules/add`, `SectionedResults`, `detailFrame` | `AddWizardModal` depends on the old `ApiService` and needs real adaptation |
| Windowing and filter | `gridWindow`, `rowWindow`, `IconButton`, `filterDraft`, `filterCriteria`, `listOrder` | Plain copy |

## Rewritten although clean

- **i18n strings** (`en/*`, `de/*`): each feature task takes the keys it needs one by one. About half belong to dropped features, and the wording was never checked for its origin.
- **`shared/storage`:** `entryReaders`, `readCache`, `cacheMigration`, `episodeRange`, `featureSettings`, `properties`, `storageTypes`, `LocalStore`, all codecs, `EntryIndex`.
- **`shared/api`:** every source client that lived in `ApiService` becomes one small client per source, modelled on `cinemetaApi`. `PosterService` is rewritten too.
- **`shared/services`:** `coverRefresh` (depends on almost everything that is rewritten), `EntryNotes` (becomes the writers), `titleSearch` (search moves to `shared/listing`), `followIndex`, `recentRows`.
- **`externalId`:** not taken over. Recognising a pasted link is a pure function of the `watchlist` domain.
- **`shared/domain`:** `sourceType`, `typeName`, `rows`, `SearchQuery`, `date`, `format`, `tags`, `columns`.
- **`design-system`:** `ActionBar`, `TabToolbar`, `TabFilters`, `FormCells`, `DuplicateGuard` and all components inherited from upstream, each after the component check above.
- **`app/wiring`:** a pattern only (one file per module plus one composition file), not copied.

## Dropped

History store and history lines, backup, `GroupCard`, `ColumnsEditor`, CSV, the game codec, `steamStoreApi`, `jikanBase`, `openLibraryApi`, `TabHelpers`.
