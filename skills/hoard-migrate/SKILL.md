---
name: hoard-migrate
description: Migrate movie, series, anime, comic (manga, manhwa, webtoon) and book notes from Media DB, Library, WatchLog, Lorebase, MediaVault or any other media plugin or hand-made watchlist into Hoard notes in this Obsidian vault.
metadata:
  version: "{{hoard-version}}"
---

# Migrate media notes into Hoard

Hoard is an Obsidian plugin that tracks movies, series, anime, comics (manga, manhwa, webtoons and the like) and books as one Markdown note per title, with a base file (normally `Hoard.base`) holding its settings. This skill moves a user's entries from another media plugin (or from hand-made notes) into that format.

You are working on a person's own data, often years of it. The source plugins change independently of Hoard, so there is no fixed recipe per source: you inspect the real vault, derive the mapping, and let the user confirm it before anything is written. The steps below are in order; do not skip ahead.

Files of this skill:

- [references/note-format.md](references/note-format.md): the complete Hoard format (folders, properties, seasons, volumes, pages, statuses, base file). The only authority on what you write.
- [references/pitfalls.md](references/pitfalls.md): traps that apply to every source (rating scales, episode numbering, chapters and volumes, book ids and pages, dates, links, data outside notes, secrets, duplicates).
- [references/known-sources.md](references/known-sources.md): hints on where known plugins keep their data. A head start, not a mapping.

## Rules

These exist because a migration that goes wrong usually goes wrong silently: the notes look fine and the damage is noticed months later.

- **Nothing is written before the user confirmed the mapping** (step 3), and nothing beyond the trial entries before they confirmed the trial run (step 4). A confirmed plan is the only thing that makes a wrong guess visible in time.
- **The source is read-only.** Never edit, move, rename or delete a source note or a source plugin's files, not even to "fix" them. The source is the user's backup until they decide otherwise in step 7.
- **Existing Hoard values win.** If a Hoard note for the entry already exists, add only properties it lacks. Hoard writes some properties even when they are empty, so `Rating: 0`, `Runtime: 0`, an empty date, a season without `Watched` for a comic, `Chapters Read: 0` and `Total Chapters: 0`, and for a book, `Pages Read: 0` and `Total Pages: 0` count as lacking. Never change how an existing comic is tracked: do not add `Volumes` to a note that counts chapters, nor a chapter counter in place of its volumes; report the source's progress instead. Any other differing value may be the user's correction; report the difference instead of overwriting it.
- **Property names only from note-format.md**, spelled exactly as listed. Hoard ignores anything else, so a misspelled name loses data without an error.
- **Do not write calculated values** (progress, totals). Hoard stores none and computes them from the seasons, chapters, volumes or pages.
- **Types and statuses are fixed.** Hoard has five types (`Movie`, `Series`, `Anime`, `Comics`, `Books`), five watchlist statuses and five reading statuses shared by comics and books (`Reading` and `Plan to read` replace `Watching` and `Plan to watch`). Map every source value onto them; never invent a type, status or folder. What does not fit is shown to the user in step 3, not forced.
- **When in doubt, leave the field out and report it.** An empty field is easy to fill later; a wrong one looks correct and is not.
- **Secrets stay where they are.** API keys, tokens and account ids from source settings never go into notes, the base, reports or chat.
- **Never overwrite a note** that you did not create in this run without the user's explicit yes.

## 1. Understand Hoard

Read [references/note-format.md](references/note-format.md) in full before going on. Then look at the vault's current Hoard state:

1. Find the root: the first `.base` file (sorted by path) with a top-level `hoard:` key. Its folder is the root.
2. If there is one, read its `hoard:` block: the `priorities` names the user knows, `halfStarRatings`, `episodeNumbering`, and the rest. These shape how source values map (for example which `Priority` names exist, whether half-star ratings are allowed). Check that its `filters` line names the root folder; report a mismatch, do not fix it. If the block is not valid YAML, stop and tell the user; neither you nor Hoard may overwrite it.
3. List existing notes under `<root>/Movie`, `<root>/Series`, `<root>/Anime`, `<root>/Comics` and `<root>/Books`, with their `IMDb ID`, `TMDB ID`, `MAL ID`, `Comic Vine ID`, `Wikidata ID`, `Open Library ID`, `ISBN`, `URL` and `Name`. A note may name its work only through a link in `URL`, so compare those too. You need them to match entries in step 5.
4. If there is no base, you will create `<root>/Hoard.base` in step 5. Ask the user for the root folder; suggest `Hoard`.

## 2. Explore the source

Find out what the vault really holds. [references/known-sources.md](references/known-sources.md) tells you where to look first for known plugins, but the vault is the authority: versions, user settings and renamed properties make every vault different.

1. Identify the source: plugins in `<configDir>/plugins/` (usually `.obsidian/plugins/`), folders and property names that match a known source, or neither (a hand-made watchlist is a valid source).
2. List every kind of entry and its count, including kinds Hoard does not hold (games, music, board games). Those stay untouched; you will report them.
3. Sample at least five notes of every kind you found, more if they vary. Record every property name, its value forms (scale, date format, links, lists, nesting) and how often it is empty.
4. Check the source plugin's folder for data files (`data.json`, a storage folder). Compare entry counts with the notes; when the JSON is richer (watch history, per-episode progress), it is the primary source. Read only what you need, and skip over credentials.
5. Read the source's settings for custom types, statuses, priorities and rating scale; they explain the values you sampled.
6. Go through [references/pitfalls.md](references/pitfalls.md) and note which pitfalls apply to this vault.

## 3. Propose the mapping

Present the plan to the user and wait for an explicit confirmation. Include:

- **Counts:** entries per source kind; which kinds migrate and which stay behind, with the reason.
- **Field table:** source field, Hoard property, transformation (scale conversion, date parsing, link stripping, episode renumbering, chapters or volumes). One row per source field, including those you drop.
- **Value maps:** every source type to `Movie`, `Series`, `Anime`, `Comics` or `Books` (manga, manhwa, manhua and western comics are all `Comics`; novels and other books are `Books`; what a work is stays in `Category`, a book's format such as ebook or audiobook in `Platform`); for a comic, whether it is tracked by chapters or by volumes, as its source data has it (nothing converts between them); for a book, its progress in pages (`Pages Read` over `Total Pages`; a source that counts chapters, words or percent has no page counter to give, so that progress is an open point); every source status to one of the five statuses of its type (comics and books share theirs, which differ from the watchlist ones); source priorities to the `priorities` names (comics and books have no priority; leave it out). Mark values with no clear target and ask instead of choosing.
- **Anime groups:** source entries that are parts of one anime (for example season 1 and season 2 kept as separate entries), recognised by MyAnimeList ids, title and year. Propose each group; the user confirms them like the rest of the mapping. A confirmed group becomes one `Anime` note with one season per part (`Season 1` to `Season N` in chain order), each with its `MAL ID` and its own `Watched`; the note's `MAL ID` is the first part's. Films, OVAs and specials are not parts. If the user declines, migrate 1:1 and tell them the consequence: the note of the first part will also show the later parts after a refresh, so progress exists twice. Make no network calls to find parts; work from the source data.
- **Open points:** fields that cannot be mapped, ambiguous values, unparseable samples, likely duplicates.
- **Matching:** how an entry finds its existing Hoard note (an id first: `IMDb ID`, `TMDB ID`, `MAL ID`, for comics `MAL ID` of a manga, `Comic Vine ID`, `Wikidata ID`, and for books the Open Library work id (`Open Library ID` of the form `OL…W`, or a work link in `URL`), then `ISBN`; then normalised title plus type and year). Compare ISBNs after normalising both sides (digits and an uppercase `X` only). An ISBN names one edition, so two notes of one work may carry different ISBNs: no ISBN match is no proof of a different book. For anime, also compare against the `MAL ID` of every season of existing notes, not only the note's own. Match inside the same type: a manga and an anime with one `MAL ID` number are different works.
- **Base changes,** shown as a diff of the `hoard:` block:
  - New base: the minimal base from note-format.md, optionally pre-filled with `hoard:` keys documented there that the source's configuration supports (for example `priorities`, `halfStarRatings`, `episodeNumbering`, `dateFormat`). Use only those keys and their documented value forms; anything you leave out keeps Hoard's default.
  - Existing base: only additions of vocabulary the mapping needs (for example a missing priority name). Never remove or rename anything, and leave every other byte of the file as it is. If nothing is needed, say so and do not touch it.

If the user changes the mapping, show the changed parts again before going on.

## 4. Trial run

Write three to five entries chosen to cover the hard cases: if present, one multi-season series with partial progress, one completed film with a rating, one comic (one tracked by volumes if the source has such, else by chapters) when the source holds any, one book with a page count when the source holds any, and one entry with dates or lists that needed conversion. Create the base and folders first if step 3 planned them.

Show the user the paths and the frontmatter you wrote, and ask them to open the entries in Hoard and check status, rating, progress (per season, per volume, per chapter count or in pages) and dates. Fix the mapping from their feedback and repeat the trial until they confirm. Notes from a rejected trial are yours to correct or remove; tell the user which.

## 5. Migrate

Migrate the remaining entries with the confirmed mapping.

- New notes go to `<root>/<Type>/<file name>.md`, with the file name rules and the body from note-format.md. Use a ` 2` suffix for name clashes; never overwrite.
- If the entry already has a Hoard note (matched as agreed in step 3), add only the properties it lacks. Keep every existing value and every extra property and body text; record differing values for the report.
- Set `Date Modified` to now on every note you write; take `Date Added` from the source when known.
- The source is not touched, so a run can be repeated: a second run with the same mapping must add nothing new.
- Work in batches for large vaults and keep a list of what you wrote, so an interrupted run can resume without duplicates.
- Read every note back after writing it and parse its frontmatter as YAML. A note that does not parse is invisible to Hoard; fix its quoting and write it again before going on.
- If an entry does not fit the mapping (an unexpected value, an unparseable date), skip the field or the entry and record it; do not improvise a new rule mid-run.

## 6. Report

Tell the user, with counts and the affected titles:

- **Created:** new Hoard notes, counted from the notes that parsed when read back, not from the writes attempted.
- **Completed:** existing notes that got missing properties.
- **Skipped:** entries not written, and why (already complete, kind not held by Hoard, unreadable).
- **Not mapped:** fields or values left out, and why; differing values kept from existing notes.
- **Base:** what was created or added, or that it was left unchanged.

After the migration the user should run "Fetch missing source data" in Hoard's settings (under Maintenance). It fetches the seasons of series and anime, the chapter total of comics that have a source id, and the cover and page total of books that have an Open Library work id or an ISBN (a book known only by its ISBN gets its work id written on the way). It skips notes that already have seasons: to add missing later parts to the note of an anime's first part, run "Refresh all titles" (settings, Sources) or refresh that title. Without it these titles show no totals and no progress until each one is opened.

## 7. Clean up

Only if the user explicitly asks. Migration is complete without it.

- Offer to remove source notes only for entries whose Hoard note holds all their migrated data. Never remove a source entry whose Hoard copy differs, was skipped, or has open points from the report.
- List what would be removed and get a yes for that list. Prefer moving to the trash (or an archive folder the user names) over permanent deletion.
- Never edit or delete the source plugin's own files (`data.json`, storage); disabling or uninstalling the plugin is the user's step in Obsidian.
