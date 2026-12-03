---
type: Decision
title: Module cut
description: Why the modules are cut the way they are, what is shared and what stays with an owner, and the rules for one module reading another.
source:
  - .fallowrc.json
  - eslint.config.mjs
  - src/modules/settings/exports.ts
  - src/modules/add/exports.ts
  - src/shared/domain/entry.ts
  - src/shared/storage/VaultLayout.ts
  - src/shared/services/SourceCache.ts
  - src/shared/listing/ListStateStore.ts
  - src/app/wiring/compose.ts
  - src/modules/comics/domain/model.test.ts
  - src/modules/books/domain/model.test.ts
  - src/shared/listing/readingOrder.ts
  - src/shared/domain/progress.ts
  - src/shared/domain/author.ts
  - src/shared/domain/read.ts
  - src/shared/util/changedKeys.ts
  - src/shared/services/EntrySourceRefresh.ts
source_commit: 1baa9b72a345569ddf7ca70d277741dd3b924ce2
---

# Module cut

The rules behind the cut. The zones, edges and lint rules as they are now: [overview](architecture/overview.md).

## Owners

Three modules own entries, cut by the form of progress:

- `watchlist` owns `Movie`, `Series` and `Anime` ([watchlist](modules/watchlist.md)).
- `comics` owns the comics, in the folder `Comics/` (plural on purpose: it is a collection, unlike `Movie/`,
  `Series/`, `Anime/`) ([comics](modules/comics.md)).
- `books` owns the books, in the folder `Books/`; progress is pages ([books](modules/books.md), [books.md](books.md)).
  Books are not part of `comics`: a comic is one Type counting chapters or volumes, a book counts pages.

No module knows all Types. Each owner reads only its own folders: its reader passes its folders to
`VaultLayout.classify`. There is no shared entry index. Only `src/app/wiring` knows both owners, where it builds them
and runs the bulk actions over them.

There is no import between the owners, in either direction. Something moves to a shared place when both owners need
it, never ahead of need. Most features are specific to one owner and stay there.

## What goes where

- **Shared UI** lives in `design-system`. Its components know no Type: they get rows, field definitions and
  callbacks. It imports only `shared` ([design-system](modules/design-system.md)).
- **`domain/`** of a module holds types and pure functions about glossary terms (see [context.md](context.md)):
  no Obsidian import, no I/O, no UI. Anything specific to a Type lives in the `domain/` of its owner.
- **`shared/domain`** holds the Entry base contract (`entry.ts`) and small pure helpers every owner uses (dates,
  colours, durations, tolerant readers, names, web addresses).
- **`shared/listing`** holds the list logic that is the same for every owner: search, filter, sorting, shelves, and
  the saved list state (`ListStateStore`, the only class there). Generic, without knowledge of a Type
  ([shared-listing](modules/shared-listing.md)).
- **`shared/util`** holds helpers that touch no glossary term. One file per topic, no catch-all file.

## What is shared between the owners

- **Entry base contract** (`shared/domain/entry.ts`, `EntryBase`): the fields every entry has. Priority, seasons
  and credits stay with the watchlist.
- **Entry reader and writer** (`shared/services/EntryReader.ts`, `shared/storage/EntryWriter.ts`): scanning the
  folders, change events, careful writing with baseline and queue. Each owner subclasses them with its folders and
  its two property functions ([shared-entries](modules/shared-entries.md)).
- **Device source cache** (`shared/services/SourceCache.ts`, `DeviceSourceCache`): API data per source id with a
  retry state per field. Each owner has its own subclass with its own store key (`sources`, `comicSources`, `bookSources`)
  ([storage](architecture/storage.md)).
- **List logic** (`shared/listing`): each owner keeps its own state key on the device (`list`, `comicsList`, `booksList`).
- **List building blocks** (`design-system`): the tab, cards, list, toolbar, selection, count line, popovers, the
  detail frame and form building blocks, and the tab bar of the Hoard view (`ViewTabs`). No CSS class there carries
  an owner's name (`hoard-list__`, `hoard-card__`, `hoard-detail__`, `hoard-shelf__`, …).
- **Reading building blocks** (`design-system/Reading*`, `Counter`, `DetailSources`, `statusVocabulary`): what the
  owners whose entries are read (comics, books) share: the list tab with authors and covers from the source cache,
  the rows, the detail view with its queued progress, the form and the edit dialog. Each owner hands in its statuses
  (a `StatusVocabulary`), colours, wording, progress section and own form fields.
- **Reading helpers** (`shared/listing/readingOrder.ts`, `shared/domain/{progress,author,read}.ts`, `shared/util/changedKeys.ts`, `shared/services/EntrySourceRefresh.ts`): the sort of an entry with authors and a read-over-total progress, the completion rule, the author-to-save rule, tolerant counters, the changed-fields helper and the common part of an owner's source refresh. Written once for comics and books.
- **Bulk runs** (`shared/services/refreshAll.ts`, `app/wiring/refreshAllAction.ts`): "Refresh all titles" and
  "Fetch missing source data" run over every owner, one entry at a time ([source-refresh](flows/source-refresh.md)).
- **Missing data** (`shared/domain/gaps.ts`, `shared/services/gapsDiff.ts`, `design-system/GapIcons.ts` and
  `GapsModal.ts`): the gap model, the result diff and the icons and dialog know no owner; each owner classifies its
  own gaps (`watchlist/domain/gaps.ts`, `comics/domain/gaps.ts`, `books/domain/gaps.ts`) and `app/wiring/gapsSpec.ts` joins them.

What only one owner uses stays with it: credits, trailers, collections and the episode grid in `watchlist`; the
volume grid in `comics`. The progress counter is shared (`design-system/Counter.ts`): chapters in `comics`, pages in
`books`.

## Kinds of classes

- No managers. A class does one thing: a `*Reader` reads and holds the entries of its owner and reports changes, a
  `*Writer` writes notes, a small `*Service` does one task. Rules about progress, status and dates are pure
  functions in `domain/`.
- No codecs. Turning note properties into an entry and back is two pure functions per owner, kept in its
  `domain/entryProps.ts`.
- Classes with these name endings are constructed only in `src/app` (lint rule, see
  [overview](architecture/overview.md)).

## Rules for edges

- No cycles between modules. Today the only module-to-module edges are type-only: `watchlist`, `comics` and `books` to
  `settings` and `add`.
- A module that owners call defines the interface itself and the owners implement it. `add` is that module: it
  defines `AddFinder` and `AddCreator`; `watchlist`, `comics` and `books` each implement both through the type-only edge, and `app` pairs them with
  `addOwner` and constructs the dialog with all owners. `add` imports only `design-system` and `shared`
  ([add-title](flows/add-title.md)).
- A module that only reads and is called by nobody would depend on the owners, not the other way round. No such
  module exists yet.
- `shared` and `design-system` have no edge to any module in `.fallowrc.json`. The lint rule would let them import a
  module's `exports.ts`; that stays a rare way out and needs a new edge and the `exports-reviewer` agent.

## Reading another module

- A module that reads another gets a type-only edge to it and imports only from its `exports.ts`.
- A module gets an `exports.ts` with its first consumer outside `app`, not before. `settings` and `add` have one;
  `watchlist`, `comics`, `books` and `agent-skills` have none.
- `settings` imports no module, so there is no cycle. A settings action that needs an owner ("Refresh all titles",
  "Fetch missing source data", the key tests, the skill install) is built in `app/wiring` and handed to the settings
  tab as an actions object.
- `settings` exports its values read-only (`ReadonlySettings`) and a read role (`SettingsRead`); changing settings
  stays inside `settings` and `app`.
- A consumer names the slice of settings it reads and takes the read role narrowed to that slice
  (`SettingsRead<CardSettings>`, `SettingsRead<ComicsTabSettings>`, …). No UI class takes the whole model.
- `comics` and `books` have the same edges as `watchlist`. `app/wiring` builds the owners and stops them on unload
  ([startup](flows/startup.md)).
- The status names are written twice: in the owner (`watchlist`, `comics`, `books`), which needs them for its rules, and in
  `settings`, as keys of the status colours, because `settings` cannot import an owner. A type test per owner keeps
  the lists equal (`watchlist/ui/cardModel.test.ts`, `comics/domain/model.test.ts`, `books/domain/model.test.ts`; the books reuse the comics' status colours).
