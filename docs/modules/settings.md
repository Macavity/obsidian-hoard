---
type: Module
title: Settings module
description: How a setting is modelled, read, validated, changed and persisted, what other modules may read, and how to add one.
source:
  - src/modules/settings/domain/model.ts
  - src/modules/settings/domain/defaults.ts
  - src/modules/settings/domain/validate.ts
  - src/modules/settings/services/SettingsService.ts
  - src/modules/settings/ui/SettingsTab.ts
  - src/modules/settings/ui/controls.ts
  - src/modules/settings/ui/sourceRows.ts
  - src/modules/settings/ui/rootRow.ts
  - src/app/wiring/rootMove.ts
  - src/modules/settings/domain/platforms.ts
  - src/modules/settings/ui/platformRows.ts
  - src/modules/settings/exports.ts
  - src/app/wiring/settings.ts
  - src/app/wiring/sources.ts
source_commit: f99f1aa6787879068fcb2cfd8d61796ffed30287
---

# Settings module

`src/modules/settings/` owns the settings model, the service that holds the effective values, and the settings tab. It imports no other module; everything it needs from the app is injected by `src/app/wiring/settings.ts`. The decisions (why everything syncs, how the base file is treated, secrets) are in [../settings.md](../settings.md); where each kind of data lives is in [../architecture/storage.md](../architecture/storage.md).

## Files

| File | Role |
| --- | --- |
| `domain/model.ts` | `HoardSettings` (every setting) and `ReadonlySettings = DeepReadonly<HoardSettings>` |
| `domain/defaults.ts` | `defaultSettings()` (fresh object per call), `DEFAULT_SETTINGS`, `CARD_SIZE_MIN/MAX`, `SHARED_SETTING_KEYS` (= all keys of the defaults) |
| `domain/platforms.ts` | `WATCH_PLATFORM_CATALOG`, `READ_PLATFORM_CATALOG` (code constants, name + brand colour), `hasPlatform`, `togglePlatform`, `addPlatform` (normalises a catalog name to the catalog's spelling) |
| `domain/validate.ts` | `validateSettings(raw: unknown): HoardSettings`, `storedTenraiEndpoint` |
| `services/SettingsService.ts` | `SettingsService`, the roles `SettingsRead<S>` and `SettingsWrite` |
| `ui/SettingsTab.ts` | `HoardSettingsTab extends PluginSettingTab`, built from the host's setting definitions |
| `ui/controls.ts`, `ui/rowContext.ts` | `ControlBindings` (control key → read/write of a setting), `RowContext`, `toggleRow` |
| `ui/rootRow.ts` | the "Root folder" row (first of the Folders group): path input with folder suggest, Move button, `RootActions` |
| `ui/platformRows.ts` | `platformGroups`: per owner a list (colour row per active platform, deletable) and a group (a switch per catalog platform, an add row) |
| `ui/*Rows.ts`, `ui/quickInfo.ts` | one builder per group of the tab |
| `exports.ts` | the public surface: types `ReadonlySettings` and `SettingsRead` only |

## Model and validation

`HoardSettings` holds colours (`statusColors`, `comicStatusColors`, `typeColors`, `priorities`, `ratingTiers`, `seasonPalette`), behaviour (`halfStarRatings`, `episodeNumbering`, `autoCompleteOnLastEpisode`, `setFinishDateAutomatically`, `dateFormat`, `autoCreateFolders`, `tenraiEndpoint`, `sourceKindCategories`) and cards (`cardSize`, `cardSizePhone`, `cardTextStyle`, `coloredTypeBadges`). The statuses themselves are fixed types (`StatusName`, `ComicStatusName`); only their colour is a setting.

`validateSettings` takes data of unknown shape and falls back **field by field**:

- colours must match `#rgb`, `#rgba`, `#rrggbb` or `#rrggbbaa`; colour maps keep only the known names;
- `priorities`: items need a non-empty `name` and a `color`; a bad colour takes the default priority's of the same name, else `NEUTRAL_COLOR`; no valid item → default list;
- `ratingTiers`: must be exactly five valid items, else the default five;
- `seasonPalette`: no valid colour → default palette; otherwise bad entries take the default at the same index;
- `cardSize*`: integer in `-3..3`; enums and booleans must match exactly;
- `tenraiEndpoint`: trimmed, kept only when `resolveTenraiEndpoint` calls it valid, else `''`;
- `sourceKindCategories`: trimmed text per source kind, missing → the kind's name;
- `watchPlatforms`, `readPlatforms`: items need a non-empty trimmed `name` (duplicates ignoring case dropped); a bad colour takes the catalog colour of that name, else `NEUTRAL_COLOR`; no valid item → empty list.

## Platforms

`watchPlatforms` and `readPlatforms` (`ColoredName[]`) are the platforms the user can pick for a watchlist or a comic entry. Two lists, one per owner: a film platform means nothing for comics and the two catalogs do not overlap.

- **The catalog is code, the user's list is the setting.** `platforms.ts` holds what Hoard offers; the setting holds what the user switched on or added. Defaults are empty, so a catalog platform added in a later release simply shows up as a new switch, no migration. A switch on adds the platform with its brand colour (neutral where the colour is not certain), off removes it.
- **The tab** (`platformRows.ts`) shows per owner a list with a colour row per active platform (empty text when none), then a group with a switch per catalog platform and an add row for an own platform (name + colour; a taken name, ignoring case, is rejected with a notice; a catalog name typed in any case is stored with the catalog's spelling and the chosen colour). Delete on the list removes any platform, catalog ones too (same as switching off). Switches and add/delete call `refresh`, as the list depends on them.
- **Names of the catalog are shown through `labelFor`**; own names unchanged.
- Consumers read the lists through `ReadonlySettings`; `exports.ts` does not change.

## Read, change, persist

```mermaid
flowchart LR
  Tab[HoardSettingsTab] -- "update(mutate, {debounce})" --> Svc[SettingsService]
  Svc -- "get() / onChange" --> Consumers[other modules via SettingsRead]
  Svc -- "diff + update(changed keys)" --> Store[SharedConfigStore]
  Store -- "hoard: block" --> Base[(base file)]
  Base -- "vault modify → reload → onChange" --> Store
  Store -- "apply(): validateSettings" --> Svc
```

- **Load**: `SettingsService.load()` calls `store.load()` and `apply()`: `current = validateSettings(store.get().settings)`, then listeners fire. `apply()` also runs on every `store.onChange` (base changed from outside).
- **Read**: `get()` returns the live object typed as `ReadonlySettings`; `onChange(cb)` fires after every change, own or synced in, and returns the unsubscribe.
- **Change**: `update(mutate, { debounce })` mutates `current` in place, emits to listeners at once, then saves. With `debounce` the save waits 500 ms after the last change (`SAVE_DELAY_MS`; sliders and text fields); a non-debounced update cancels the timer and saves everything pending. `flush()` saves a pending debounced change (called on unload).
- **Persist**: `save()` compares `current` with `validateSettings(store.get().settings)` via `changedKeys`, and passes only the differing keys through `store.diff()` to `store.update()`. No difference, no write. `SharedConfigStore` patches those keys into the `hoard:` block (see [../settings.md](../settings.md)).
- **Failure**: `HoardSettingsTab.save` catches a rejected update and logs `[Hoard] could not save settings`; the user sees nothing. An unreadable `hoard:` block is not overwritten; the store sends the `config-unreadable` notice.

## The settings tab

`HoardSettingsTab.getSettingDefinitions()` creates a fresh `ControlBindings` and a `RowContext` (`settings`, `controls`, `save`, `refresh`) and returns the groups in order: progress, display, status colours, comic status colours, type colours, priorities (+ add), rating tiers, season palette, folders, kind categories, watch platforms (list + switches/add group), read platforms (list + switches/add group), sources, agents, maintenance, quick info.

Two kinds of rows:

- **Declared controls** (toggle, dropdown): the builder calls `ctx.controls.bind(key, { is, get, set })` and puts the key in the definition. The host then calls `getControlValue(key)` → `ControlBindings.read`, and `setControlValue(key, value)` → `ControlBindings.mutation` → `save`. An unknown key or a value failing `is` saves nothing.
- **Rendered rows** (`render: (setting) => …`): build their own components and call `ctx.save(mutate, { debounce })`; rows that add or remove list items call `ctx.refresh()` afterwards.

## What other modules get

`exports.ts` exports only the types `ReadonlySettings` and `SettingsRead`. `SettingsRead<S>` is `{ get(): S; onChange(cb): () => void }`; a consumer narrows `S` to the slice it reads (e.g. `Pick<SettingsRead<ProgressSettings>, "get">` in the watchlist's progress section). Nobody outside the module gets `SettingsWrite`; the composition passes `settings.settings` (the service) where a `SettingsRead` is expected.

## Actions injected from `app/wiring`

The tab runs work it does not own through four interfaces declared next to their rows; each says "the settings module imports no other module":

| Interface (file) | Members | Wired in |
| --- | --- | --- |
| `SourcesActions` (`ui/sourceRows.ts`) | `secret`, `setSecret`, `closed`, `test`, `refreshAll` | `sourcesActions()` in `app/wiring/sources.ts`; `refreshAll` added in `compose.ts` |
| `MaintenanceActions` (`ui/maintenanceRows.ts`) | `fetchMissingTotals` | `compose.ts` |
| `AgentActions` (`ui/agentRows.ts`) | `installSkills`, `skillsStatus` | `agentActions()` in `app/wiring/settings.ts` |
| `RootActions` (`ui/rootRow.ts`) | `root`, `move` | `rootActions()` in `app/wiring/rootMove.ts` (check, confirm, move, notice); `compose.ts` |

`registerSettingsTab` is called right after `startSettings`, before the rest is wired, so a later wiring failure still leaves a settings tab. Until the real actions exist, `lazySourcesActions` / `lazyMaintenanceActions` / `lazyAgentActions` / `lazyRootActions` answer safely: default secret name shown as not found, a pick dropped, a test failing, clicks doing nothing, skills reading `missing`.

`startSettings(vault, yaml, register, notify)` detects the base (`detectBase`), builds `VaultLayout` from its path, `SharedConfigStore` (with `SHARED_SETTING_KEYS`) and `SettingsService`, defers base creation when no base exists, loads, checks the base's folder filter, creates the folders when `autoCreateFolders` is on, and starts watching. It returns `SettingsWiring`: `settings`, `store`, `layout()`, `onRootChanged`, `filterMissing`, `unload()`. Start order: [../flows/startup.md](../flows/startup.md).

### Key handling (`app/wiring/sources.ts`)

`wireSources` builds `SecretNames` (per-device names in the `LocalStore`) and `SecretStore` (reads `app.secretStorage.getSecret(name)`, or nothing when the host has no secret storage). For the tab:

- `secret(key)` → `{ name, custom, found }`, never the value;
- `setSecret(key, name | null)` → `SecretNames.set`, then `syncKeys()` even when storing failed;
- `closed()` → `syncKeys()`; it is the cleanup each key row returns from `render`;
- `test(source)` → `testTmdbKey` / `testOmdbKey` (rejecting with `no-key` without a request when the key is missing), `testTenrai` with the endpoint setting, or the injected Comic Vine test; never rejects, returns `{ ok }` or `{ ok: false, text: apiErrorShort(error) }`.

`syncKeys()` compares the current `SecretValues` with the ones last seen; on a difference it calls `cache.resetNoKey()` and every `onKeysChanged` callback. Clients and the refresh that consume the keys: [shared-api.md](shared-api.md), [../flows/source-refresh.md](../flows/source-refresh.md).

## Adding a setting

1. Add the field to `HoardSettings` (`domain/model.ts`).
2. Add its default in `defaultSettings()`. That alone puts it into `SHARED_SETTING_KEYS`, so it syncs.
3. Add its reader to `validateColors`, `validateCards` or `validateBehavior` in `validate.ts`; a field missing there is not in the object `validateSettings` returns.
4. Add a row to the fitting `ui/*Rows.ts` (`toggleRow` for a boolean; `controls.bind` for a dropdown; a `render` row with `ctx.save` otherwise) and its texts to the i18n files.
5. Read it in the consumer through a narrowed `SettingsRead<S>`.

A device-only value is not a setting: it goes into the `LocalStore` ([../architecture/storage.md](../architecture/storage.md)).
