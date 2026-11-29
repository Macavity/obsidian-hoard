---
title: Hoard wiki
description: Router of the Hoard codebase wiki; names the page that answers a question.
profile:
  depth: standard
  coverage:
    - src/
    - skills/hoard-migrate/
  exclusions:
    - scripts/
    - test/
    - hoard-test-vault/
    - node_modules/
    - dist/
    - coverage/
    - pnpm-lock.yaml
    - docs/images/
    - .claude/
    - root tooling config
source_commit: 1baa9b72a345569ddf7ca70d277741dd3b924ce2
---

# Context

Hoard is an Obsidian plugin that tracks films, series, anime, comics and books. Every tracked work is one note in the vault; its properties hold the user's values, and data fetched from the sources lives in a cache on the device. Three owner modules (`watchlist`, `comics`, `books`) share generic entry, listing and UI code and are wired together in `src/app/wiring`. Setup, commands and the PR gate are in [README](../README.md), [CONTRIBUTING](../CONTRIBUTING.md) and [CLAUDE.md](../CLAUDE.md).

- **Entry**: one tracked work, stored as exactly one note.
- **Owner**: a module that owns entries: `watchlist` (Movie, Series, Anime), `comics` (folder `Comics/`) or `books` (folder `Books/`).
- **Type**: what a watchlist entry is; it follows from the note's folder.
- **Category**: the user's own free classification; no effect on behaviour or path.
- **Season / Volume**: a section of an entry with its own progress and release date.
- **Progress**: computed when shown, never stored.
- **Source**: an external API (TMDB, OMDb, Cinemeta, Tenrai, Comic Vine, Wikidata, Open Library).
- **Device cache**: API data per source id; not synced.
- **Base file**: the `.base` file in the root folder whose `hoard:` block holds the synced settings.
- **Shelf**: a row of the card view (a strip or a grouping).

Full glossary: [context.md](context.md).

```mermaid
flowchart TD
    app["app: main.ts + wiring"] --> watchlist & comics & books & settings & add & agentskills["agent-skills"]
    watchlist & comics & books -. types only .-> settings & add
    watchlist & comics & books & settings & add --> ds["design-system"]
    watchlist & comics & books & settings & add & agentskills & ds --> shared
    shared --> api["api: source clients"]
    shared --> entries["services + storage: reader, writer, cache"]
    shared --> listing["listing: search, filter, shelves"]
    entries --> vault[("vault notes + base file")]
    entries --> device[("plugin data + secrets")]
    api --> net(("sources"))
```

# Types

No additions to the shipped vocabulary. The flat pages in `docs/` are `Decision` pages (the why); `context.md` is `Domain`.

# Navigation

## Architecture

- [architecture/overview.md](architecture/overview.md): which zones and layers exist, which imports are allowed, where objects are built?
- [architecture/storage.md](architecture/storage.md): what is stored where (note, base file, plugin data, secrets, device cache), by which class, and what syncs?

## Modules

- [modules/watchlist.md](modules/watchlist.md): how is the watchlist module built and where do I change what?
- [modules/comics.md](modules/comics.md): how is the comics module built (chapter or volume mode, sources, UI) and where do I change what?
- [modules/books.md](modules/books.md): how is the books module built (pages, Open Library, UI) and where do I change what?
- [modules/settings.md](modules/settings.md): how is a setting modelled, validated, persisted and read by other modules, and how do I add one?
- [modules/shared-api.md](modules/shared-api.md): which client talks to which source, how are failures classified and requests paced, how do I add a source?
- [modules/shared-entries.md](modules/shared-entries.md): what do `EntryReader`, `EntryWriter` and `DeviceSourceCache` do and how does an owner parametrise them?
- [modules/shared-listing.md](modules/shared-listing.md): how do search (grammar), filter, sort, shelves and the saved list state work?
- [modules/design-system.md](modules/design-system.md): which UI building block for what, and how is a list tab composed?

## Flows

- [flows/startup.md](flows/startup.md): what happens from `onload` to a usable view, how does a failed start degrade, what does unload do?
- [flows/add-title.md](flows/add-title.md): how does the add dialog get from a query or pasted link to a written note?
- [flows/source-refresh.md](flows/source-refresh.md): what triggers a fetch, how is the answer composed and retried, what lands in the note versus the cache?
- [flows/edit-and-write.md](flows/edit-and-write.md): what happens between a user edit and the redrawn view (baseline, changed properties, stamps, failures)?

## Decisions (the why)

- [values.md](values.md): what will Hoard not trade away? Normative; read before proposing work.
- [module-cut.md](module-cut.md): why are the modules cut this way, and what are the rules for one module reading another?
- [technical-framework.md](technical-framework.md): which architecture and tooling rules are enforced, and where?
- [note-format.md](note-format.md): which folders and properties make up a note, and what are the principles for reading and writing it?
- [settings.md](settings.md): why does every setting sync through the base file, and why do keys stay on the device?
- [data-sources.md](data-sources.md): which sources serve which Type, what is the ranking per field, what must a fetch keep when a source fails?
- [watchlist.md](watchlist.md): which rules does the watchlist follow for writing, status, source data and the library, and why?
- [comics.md](comics.md): why do comics behave as they do (one type, chapters or volumes, what a source may change, what was left out)?
- [books.md](books.md): why do books behave as they do (own owner, pages only, Open Library and not Google Books, what a source may change, what was left out)?
- [agent-skills.md](agent-skills.md): why is the migration skill embedded, analysis-driven and installed only on a click?

## Concepts

- [context.md](context.md): what do the domain terms mean and where is each defined?