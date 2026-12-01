---
type: Decision
title: Settings and sync
description: Why every setting syncs through the base file, how the base file is treated, and why keys stay on the device.
source:
  - src/shared/storage/SharedConfigStore.ts
  - src/shared/storage/baseFile.ts
  - src/shared/storage/VaultLayout.ts
  - src/shared/storage/SecretNames.ts
  - src/shared/storage/SecretStore.ts
  - src/shared/storage/LocalStore.ts
  - src/app/wiring/settings.ts
  - src/app/wiring/sources.ts
  - src/app/wiring/rootMove.ts
  - src/modules/settings/ui/rootRow.ts
  - src/modules/settings/ui/sourceRows.ts
  - src/modules/settings/domain/defaults.ts
  - src/modules/settings/domain/platforms.ts
source_commit: f99f1aa6787879068fcb2cfd8d61796ffed30287
---

# Settings and sync

Every setting syncs: all of them live in the `hoard:` block of the base file in the root folder (`Hoard.base` unless the user renamed it) (`SHARED_SETTING_KEYS` is every key of the defaults). Two devices on one vault read and write the same notes, so they need the same vocabulary, colours and behaviour. The only exceptions stay on the device, in the plugin data (`LocalStore`): UI state such as collapsed seasons, and the names of the secrets the keys are read from. The secrets themselves are in Obsidian's secret storage.

How a setting is modelled, validated, changed and saved: [modules/settings.md](modules/settings.md). What lives where overall: [architecture/storage.md](architecture/storage.md).

## The base file

- **The root is where the base is.** The root folder is the folder of the first (path-sorted) `.base` file with a top-level `hoard:` key; without one it is `Hoard`.
- **The base that defines the root holds the settings, whatever its name.** In the root folder, `Hoard.base` wins if it has a `hoard:` key, otherwise the first such base there that is not an Obsidian copy (`<name> <n>.base`) of another one (`detectBase`, `VaultLayout.findBase`); the layout carries its file name (`baseName`). A user may rename the base, for example to use it as a named view, and the settings follow it; a copy (`Hoard 1.base`, `Movies 1.base`) sorts before its original but does not take over. Two `hoard:` bases in the root with unrelated names stay ambiguous: the first by path holds the settings, and the plugin does not warn. A base the plugin creates is always named `Hoard.base`. Before this rule, root detection accepted any name while the settings were read only from `Hoard.base`, so a renamed base silently lost its settings.
- **The root follows the base.** `SharedConfigStore.onRelocate` fires when a `.base` is renamed (new or old path) or the current base is deleted, and when a `.base` with a `hoard:` key is created or modified while the store is deferred or the current base is missing (sync delivers a move as delete + create). `SettingsWiring.relocate` then detects the root again, loads the settings from the base, rewrites its folder filter (`ensureFilter`) and emits `onRootChanged` only if the root changed, so the readers rescan. A deleted base with no other hoard base: the root stays, the settings fall back to the defaults and the store is deferred again. One run at a time, plus at most one follow-up run for a burst of events.
- **The user chooses the root.** First row of the Folders group, "Root folder": a path input with a folder suggest and a Move button (`rootRow`; `/` is the vault root). `RootMover.check` validates the normalized path (`\` is a separator too) and refuses a `..` segment, a hidden folder such as `.obsidian` (the vault index does not see it, so the root would vanish), a control character, the same root, a change of case only (one folder on macOS and Windows; renaming it in the explorer works, and the root follows), a file as target, a target inside a type folder, and a target that already holds `Movie`, `Series`, `Anime`, `Comics`, `Hoard.base` or a file with the current base's name (case ignored). After a confirm dialog, `move` flushes pending writer edits and renames the type folders with `fileManager.renameFile` (links are updated), then the base **last**, under its own name, then relocates. Base last: while it is still in the old root, every failure leaves the root old and consistent; a failing rename stops, and the notice names the folders already moved. If after the move another `hoard:` base sorts first and takes the root, the move reports `other-base` instead of success. A `hoard:` base with an unrelated name already in the target is not refused (`check` reads no contents); it may then hold the settings instead. Other files in the old root stay there, and the old folder is not deleted. On a fresh install (no base) the base is created directly at the target (`createBaseAt`) and the target becomes the root; if creating it fails, the move stops before anything is renamed.
- **No base is created at start.** A fresh install writes no base until the first real write: a changed setting (`SharedConfigStore.update` → `ensureBase`) or the first note write of an owner (`EntryWriter` → `ensureBase`). Opening the view must not leave traces in a vault. The new base gets a folder filter on the root, one table view and the full current settings. The one thing start may create is the root and type folders, and only when `autoCreateFolders` is on (default off).
- **A second device adopts, it does not create.** While the base is deferred, any `.base` with a `hoard:` block that is created or modified in the vault is adopted: the root is detected again, the settings are loaded from it, and the owners' readers rescan (`onRootChanged`). If creating the own base fails because one appeared meanwhile, that one is adopted too. So two devices never end up with two bases.
- **Only its own block.** A settings write replaces or appends the `hoard:` block and leaves every other line byte-identical; the user's filters and views are theirs. Inside the block, only the changed keys are patched onto what the file holds now, so keys the plugin does not know survive.
- **One exception: the folder filter.** At start with an existing base and on adoption, `ensureFilter` checks the `file.inFolder("…")` item under `filters: and:`. If it names another folder than the root, that one line is rewritten to the root. If there is no such filter, nothing is written and the app shows a notice at start that the base may list notes outside the root.
- **The file wins.** A change of the base from outside (sync, hand edit) is reloaded on the vault's `modify` event and applied at once; the plugin's own write echoes back identical and is ignored. A broken or missing value falls back to its default, field by field. A block the plugin cannot parse is neither loaded nor overwritten: a settings save then writes nothing and reports `config-unreadable`.
- **Only what changed is written.** A save sends the keys whose value differs from what the base already yields; no difference, no write. With an existing base, the in-memory config moves on only after a successful write, so the next save diffs against the file state and tries again. A base that could not be created is logged, not shown, and is created with the next change.

## Platform lists

`watchPlatforms` and `readPlatforms` sync like every other setting: they are lists of `{name, color}` in the `hoard:` block. The catalog they are picked from is code (`platforms.ts`), not part of the base, so the base holds only what the user turned on or added. Details: [modules/settings.md](modules/settings.md).

## Sources and keys

The Tenrai endpoint is a setting and syncs like every other; an address that is not usable is stored as empty (= the default endpoint). The keys (TMDB, OMDb, Tenrai, Comic Vine) are secrets in Obsidian's secret storage on the device and are never written to the base file or the plugin data.

- **Hoard only knows the name.** Each key row is Obsidian's own secret picker (`SecretComponent`): the user picks or creates a named secret there. Hoard's view of the storage is `getSecret(name)` alone; it writes, overwrites and deletes no secret.
- **Names are per device.** A key has to be entered on every device anyway, and secret names can differ. The plugin data holds only what differs from the default name (`hoard-tmdb-key`, `hoard-omdb-key`, `hoard-tenrai-key`, `hoard-comicvine-key`): another name, or an empty one for a key the user unlinked. No stored names means all defaults, so an install that only ever used the default names works without a pick.
- **A missing secret is no key.** A name without a secret, an empty value, or an Obsidian without secret storage all read as "no key"; nothing is reported at start. The row names a picked secret that was not found; the name stays stored, so the key works as soon as the secret exists on this device.
- **Unlinking is stored.** Clearing the picker stores the empty name, which is never looked up, so the key is off even while the default secret exists. Falling back to the default would make the clear button do nothing. Picking the default name again removes the stored entry.
- **No write point, so keys are compared.** Hoard never learns when a secret changes. `syncKeys` compares the keys with the ones last seen and, on a difference, makes every cached field that waited for a key due again. It runs at start, after a pick (even when the name could not be stored) and when the key rows close. Requests always read the secret at the moment they are made, so a secret edited while the settings stay closed is used at once, but fields that waited for a key become due only at the next of those three points.
- **A test runs on click only**, never on a pick; a pick resets the shown status and makes a running test stale. Without a found secret the Test button is disabled, except for Tenrai, which can answer without a key. Editing the Tenrai endpoint resets the Tenrai key row's status as well.

What the sources do with the keys, and what happens to a source without one: [data-sources.md](data-sources.md), [modules/shared-api.md](modules/shared-api.md).
