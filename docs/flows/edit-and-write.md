---
type: Flow
title: One edit, from click to note to redraw
description: What happens between a user edit in the UI and the redrawn view: writer entry points, baseline, changed-properties diff, stamps, echo, failures.
source:
  - src/shared/storage/EntryWriter.ts
  - src/shared/services/EntryReader.ts
  - src/shared/storage/noteWrite.ts
  - src/shared/util/changedKeys.ts
  - src/modules/watchlist/ui/progressSection.ts
  - src/modules/watchlist/ui/DetailModal.ts
  - src/design-system/EntryEditModal.ts
  - src/design-system/favoriteToggle.ts
  - src/design-system/ListTab.ts
  - src/app/notices.ts
source_commit: f99f1aa6787879068fcb2cfd8d61796ffed30287
---

# One edit, from click to note to redraw

Every edit of an entry goes UI → `EntryWriter` → note properties → `EntryReader` → UI. The UI never writes a note itself and never redraws from its own result alone: it redraws from the reader. Classes and their parameters: [../modules/shared-entries.md](../modules/shared-entries.md). Why writes are this careful: [../watchlist.md](../watchlist.md), [../note-format.md](../note-format.md).

```mermaid
sequenceDiagram
  participant UI as UI (modal / card menu)
  participant W as EntryWriter
  participant FM as fileManager.processFrontMatter
  participant R as EntryReader
  participant MC as metadataCache
  UI->>W: save(before, after) / queueSave(before, after)
  Note over W: queueSave waits 500 ms, every write joins one chain
  W->>W: changed = changedKeys(toProps(before), toProps(after)) minus keptProps
  alt nothing changed
    W-->>UI: ok true, no write, no stamp
  else
    W->>FM: updateFrontMatter, apply changed and stamp keys to raw
    FM->>R: noteOwnWrite(id, raw) inside the callback
    R->>R: put, entry differs, notification queued (150 ms)
    FM-->>W: written
    W->>W: ensureBase(), moveIfRenamed()
    W-->>UI: id and ok true
    MC->>R: changed event (vault echo), same entry, nothing happens
    R->>UI: onChange, ListTab.render and DetailModal.onEntriesChanged
  end
```

## 1. UI callback: which entry point

| Trigger | Call | Stamped |
| --- | --- | --- |
| Episode / season click (`EpisodeProgress.change` in `watchlist/ui/progressSection.ts`), comic progress click (`ComicDetailModal.queueChange`) | `writer.queueSave(readerEntry, after)` | yes, on flush |
| Detail view field (`DetailModal.edit` → `save`), edit form (`EntryEditModal.save`), add credit | `await writer.flush()`, then `writer.save(before, after)` | yes |
| Favourite (`toggleFavorite` in `design-system/favoriteToggle.ts`, `DetailModal.toggleFavorite`) | `writer.saveQuiet(before, withFavorite(...))` | no |
| Source refresh (`SourceRefreshService`, `ComicRefreshService`) | `await writer.flush()`, then `writer.saveQuiet` | no ([source-refresh.md](source-refresh.md)) |
| Selection actions (`shared/services/bulkActions.ts`) | `writer.save(before, after, { bulk: true })` | yes |

Callers of `save` flush first so queued clicks are already in the note the save starts from. The detail modals additionally run their saves through a `SerialQueue`, so two saves of one view never overlap.

## 2. Baseline: what `before` means

`before` is the state the edit started from, normally the reader's current entry (`entries.get(id)`); `after` is `change(before)`. The writer never compares with the note's content: it compares `before` with `after`.

- **`queueSave`** keeps one pending edit per id: the first `before` stays the baseline, each further click only replaces `after`. The 500 ms timer restarts with every click; `flush()` writes all pending edits.
- **A click while the queued write is running**: `buildingOn(before)` checks `inFlight`. If the click was made on the state that running write started from (the reader has not caught up), the new edit's baseline is that write's `after`, so the click builds on it instead of undoing it.
- **`save` / `saveQuiet` with a queued edit of the same id** (`saveNow`): the queued edit is dropped and its baseline is used with the new `after`, so both go out as one write.
- **Rename in the vault while an edit is queued**: `followRename` moves the pending edit to the new id.
- The view shows the queued state meanwhile: `EpisodeProgress.shown()` returns its local `after` as long as the reader still holds the very entry object the click was made on.

## 3. "Only changed properties" in code (`EntryWriter.write`)

1. `fileOf(before.id)`: no note → notice `edit-lost`, `{ ok: false }`.
2. `unstamped = toProps({ ...after, dateModified: before.dateModified })`.
3. `changed = changedKeys(toProps(before), unstamped)` minus `spec.keptProps(after)`. `changedKeys` compares each key's `JSON.stringify` value; a key present on one side only counts as changed.
4. `changed` empty → return `{ ok: true }` without touching the file. An edit that changes nothing does not stamp `Date Modified`.
5. Stamped: `to = toProps(spec.stamp(before, after, now))`, and the keys that differ between `unstamped` and `to` are appended after the edit's own keys (so a property a stamp adds comes last in the note). Quiet: `to = unstamped`.
6. Inside `processFrontMatter`, `apply` walks only those keys of the note's own property object `raw`: the value is `spec.patchProp ? patchProp(key, raw[key], to[key], before, after) : to[key]`, with `to[key]` undefined for a key missing in `to`; an undefined value deletes the key, anything else is written.

Consequences: properties the plugin does not know, and known properties this edit did not change (even if they were hand-edited meanwhile), keep the note's value. `patchProp` extends the same rule into `Seasons` / `Volumes` via `patchList`. For `History` it rebases onto the note's raw current value, not the reader's state, so a line another device synced in meanwhile is kept even when the edit empties the entry's own history (the key goes only when no line is left); several lines of today with the same action (a sync merge) are joined.

## 4. Stamps

- `Date Modified` is set by the owner's `spec.stamp` to `now.toISOString()` on every stamped write that changes something; `setNotes` stamps `spec.dateModifiedProp` directly.
- Comics: `stamp` also applies `stampRead` (`Last Read`).
- Watchlist: `Last Watched` is not a writer stamp. The progress section wraps its changes in `stampWatched`, and `changeStatus` applies it for a status picked by hand; it then travels as an ordinary changed property.
- `History`: `spec.stamp` also builds the history lines from `before → after` (one line per day and action, merged into today's line); the line is part of the same write as the edit.
- `saveQuiet` (source refresh, favourite) skips `spec.stamp` entirely and so writes no history.

## 5. Vault, reader, redraw

- Inside the frontmatter callback the writer hands the properties as written to `reader.noteOwnWrite(id, {...raw})`. The reader rebuilds the entry with `fromProps` and, if it differs, queues one notification.
- When Obsidian's `metadataCache` later fires `changed` for the same file, `put` finds an equal entry and does nothing: one redraw per write.
- After the write: `ensureBase()` (creates the base file on the first real write; a failure is logged and does not fail the save), then `moveIfRenamed`: when name or folder changed, `fileManager.renameFile` to the new path and the reader's entry moves to the new id, which the save returns. A taken target keeps the old name, reports `target-exists` and still returns `ok: true` with the old id.
- 150 ms after the last change the reader emits `onChange`. `ListTab` prunes its selection and renders; `DetailModal.onEntriesChanged` recounts the collection button and, when its entry changed, repaints the whole view like a save does. A hand edit of the note in Obsidian takes the same path from the `changed` event on.
- `DetailModal.save` also repaints directly after the save returns and hands a new id to its progress section (`moveTo`).

## 6. Failure path

| Failure | Where | Result |
| --- | --- | --- |
| Note is gone | `fileOf` | `notify("edit-lost", id)`, `ok: false` |
| Properties are not valid YAML | `updateFrontMatter` catches `YAMLParseError` | `notify("invalid-yaml", basename)`, `ok: false`, nothing written |
| Any other write error | `updateFrontMatter` | `notify("write-failed", basename)`, `ok: false` |
| Rename target exists | `moveIfRenamed` | `notify("target-exists", path)`, properties written, name kept |
| Note cannot be created | `create` | `notify("create-failed", name)`, `null` |

`notify` is `showStorageNotice` from `src/app/notices.ts`, passed in by the composition: it maps the code to a translation key and shows an Obsidian `Notice`. The storage layer holds no text. With `{ bulk: true }` the writer stays silent and the bulk run reports the failures itself. The favourite toggles show `notices.favorite.failed` on `ok: false` in addition to the writer's notice. `EntryEditModal` stays open when `ok` is false. A failed queued flush from the timer is logged (`[Hoard] could not write queued edits`).

## Unload

`compose().unload` awaits `writer.flush()` of both owners before the settings unload; `EpisodeProgress.destroy` (called when the detail view closes) flushes as well, so a queued click is not lost.
