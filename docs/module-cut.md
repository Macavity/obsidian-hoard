# Module cut

## Owners

Two modules own entries, cut by the form of progress:

- `watchlist` owns `Anime`, `Movie` and `Series`.
- `comics` owns `Comic`, in the folder `Comics/` (plural on purpose: it is a collection, unlike `Movie/`, `Series/`, `Anime/`).

No module knows all Types. Each owner reads only the folders of its own Types. There is no shared entry index and no shared dispatcher.

Most features are specific to one owner and stay there. Only what is listed below is shared.

There is no import between the owners, in either direction. What both need was taken out of `watchlist` into a shared place when `comics` first needed it, never ahead of need; the watchlist's behaviour did not change.

## What goes where

- **Shared UI** lives in `design-system`. Its components know no Type: they get rows, field definitions and callbacks.
- **`domain/`** holds types and pure functions about glossary terms (see `context.md`), nothing else: no Obsidian, no I/O, no UI, no state. `shared/domain` holds only the Entry base contract and the vocabulary every owner uses. Anything specific to a Type lives in the `domain/` of its owner.
- **`shared/listing`** holds the list logic that is the same for every owner: search, filter, sorting, shelves. Generic and strictly typed, without state and without knowledge of a Type.
- **`shared/util`** holds helpers that touch no glossary term. One file per topic, no catch-all file.

## What was generalised out of `watchlist`

- **Entry base contract** (`shared/domain`): the fields every entry has. Priority, seasons and credits stay with the watchlist.
- **Entry reader and writer** (`shared/services`, `shared/storage`): scanning a folder, change events, careful writing with baseline and queue. Parametrised by the folder and the two property functions of the owner.
- **Device source cache** (`shared/services`): API data per source id with a retry state per field; each owner has its own, with its own key space.
- **List logic** (`shared/listing`): shelves, filter state, saved list state and its tolerant reading, search and sorting. Each owner keeps its own state key on the device.
- **List building blocks** (`design-system`): the tab, cards, list, toolbar, selection, count line, popovers, the detail frame and form building blocks. CSS classes carry the prefix `hoard-list__`, not an owner's. The two-tab bar of the Hoard view lives there too.
- **Bulk runs** (`shared/services`, `app/wiring`): "Refresh all titles" and "Rewrite all note properties" run over every owner, one entry at a time.

What only one owner uses (credits, trailers, collections, episode grid for the watchlist; volume grid and chapter counter for comics) stayed where it is.

## Kinds of classes

- No managers. A class does one thing: a `*Reader` reads and holds the entries of its owner and reports changes, a `*Writer` writes notes, a small `*Service` does one task. Rules about progress, status and dates are pure functions in `domain/`.
- No codecs. Turning note properties into an entry and back is two pure functions per Type, kept in the owner.

## Boundaries

The technical framework starts with an empty frame: `app`, `design-system`, `shared`, `styles`, `tooling` and `test-helpers`. The zone of a module and its edges are defined when the module is built.

Rules for those edges:

- The spec of the task that adds a module names its zone and its edges.
- No cycles between modules, checked in review.
- A module that only reads and is called by nobody depends on the owners (the dashboard). A module that owners call defines the interface itself and the owners implement it (the add dialog).
- `shared` may import a module through a listed edge, as a rare way out.

## Reading another module

`settings` and `watchlist` are the first modules, and the pattern for every further one (`add` followed):

- A settings action that needs `watchlist` (rewrite all note properties) is built in `app/wiring` and handed to `settings`, so `settings` still imports no module.
- A module that reads another gets a type-only edge to it and imports only from its `exports.ts`. `settings` imports no module, so there is no cycle.
- `settings` exports its values read-only and a read role; changing settings stays inside `settings` and `app`.
- A consumer names the slice of settings it reads and takes the read role narrowed to that slice. No consumer takes the whole model.
- A module gets an `exports.ts` with its first consumer outside `app`, not before. `add` got its `exports.ts` with `watchlist`, its first consumer.
- `add` is the module that owners call: it defines `AddProvider`, `watchlist` implements it through a type-only edge, and `app` constructs the dialog. `add` imports only `design-system` and `shared`.
- `comics` has the same edges as `watchlist`: `design-system`, `shared`, and type-only `settings` and `add`. `app` and `styles` have an edge to `comics`. `app/wiring` builds both owners and stops both on unload.
- The status names are written twice, in `watchlist` and `comics` (which own them, for the rules) and in `settings` (as keys of the colours), because `settings` cannot import either. A type test per owner keeps the lists equal (`cardModel.test.ts`, `comics/domain/model.test.ts`).
