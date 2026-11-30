# Pitfalls

Source-independent traps. Each one: symptom, check, rule. Apply them to what the vault actually contains.

## Rating scales

- Symptom: ratings land too high, too low, or all in one bucket after the move.
- Check: find the maximum value used in the source (and the plugin's scale setting if there is one). Scales seen: 0 to 5 with half stars, 1 to 10, 0 to 100, user-defined maximums with steps of 1, 0.5 or 0.1. Separate the user's own rating from provider or community scores; they are different data.
- Rule: convert from the scale actually in use to the target scale, round to the target's allowed steps, and keep 0 or empty as "unrated", not as a bad score. Never copy a community score into the personal rating.

## Episode numbering

- Symptom: watched episodes shift by a season, or a second season shows as unwatched.
- Check: does the source store absolute numbers across all seasons, or numbers that restart per season? Look at a multi-season title and compare the stored list against the season sizes (and offsets, if any). Check whether specials, season 0 or skipped episodes exist and how they are counted.
- Rule: convert deliberately, walking the seasons in order, and spot-check at least one multi-season title by hand. Do not guess season sizes; if a total is unknown, write no season for that title and report its watched count, as the note format describes.

## Chapters and volumes

- Symptom: a comic shows no progress, the wrong progress, or finishes too early; a manga or anime with the same id number shows up as the other one.
- Check: does the source count chapters, single volumes or both? Is the total known (a running series often has none)? Are ids of the right kind: a MyAnimeList manga id is a different number space from an anime id.
- Rule: a comic is tracked by chapters or by volumes, never both: nothing converts between them, and volumes win if a note holds both. Write volumes when the source tracks single volumes, or counts them with a known total, one entry for every volume including the unread ones; otherwise write the chapter counter. A volume count without a total is an open point for the user, not a guess. Never invent a total: an unknown total is `Total Chapters: 0`, which shows no percentage and never completes by itself. Write the status the user had. Put an anime id only into an anime note and a manga id only into a comic.

## Book ids and editions

- Symptom: a migrated book gets no cover and no page total, or the wrong book's data.
- Check: what kind of id the source holds. Open Library has works (`OL…W`, one per book) and editions (`OL…M`, one per printing); sources store either, often as a path (`/works/OL45883W`) or a link. Look at ISBNs too: some sources keep an ISBN-10 and an ISBN-13, or a list of all editions' ISBNs, and some write them with hyphens or as bare YAML numbers. Ids of other sites (Google Books, Hardcover) have no counterpart.
- Rule: write `Open Library ID` only for a work id, bare and uppercase (`OL45883W`). For an edition id write no `Open Library ID`; keep the ISBN instead, which Hoard resolves to the work and then writes the work id itself. Write one ISBN as a quoted text of digits (and a final `X`), never as a bare number: YAML drops leading zeros, and an ISBN-10 with two of them comes back wrong. Never take an ISBN from a different edition than the one the source names for the user's copy without saying so in the mapping.

## Pages and reading progress

- Symptom: a book shows the wrong percentage, finishes too early, or reopens as `Reading` after the move.
- Check: does the source count pages, chapters, words or percent, and is its page count the user's progress or only the book's length? A provider's page total is often an estimate across editions. Find books marked read or completed whose pages read are below their total.
- Rule: Hoard counts pages only. Write `Pages Read` and `Total Pages` only from page counts; any other unit is an open point, not a conversion. An unknown total is `Total Pages: 0`, never a guess. Write the status the user had; a book completed below a known total is an open point, because Hoard reopens it to `Reading` on its next page change. Pages read above the total are a source inconsistency to report.

## Anime parts as separate notes

- Symptom: one anime shows up as several notes (one per season or cour), and after a refresh the note of the first part lists the later parts as seasons too, so progress exists twice.
- Check: group source anime entries by `MAL ID` chains, title stem (`Title`, `Title 2nd Season`, `Title Season 3`) and year. Note which entries are TV or ONA parts and which are films, OVAs or specials.
- Rule: propose the groups in the mapping and let the user confirm. A confirmed group is one note with one season per part, each with its own `MAL ID` and `Watched`. Films, OVAs and specials stay separate notes. If the user declines, migrate 1:1 and name the consequence. Never merge on a guess.

## Links in lists

- Symptom: genres, cast or creators show up as `[[Drama.canvas|Drama]]` or as unresolvable links.
- Check: look at list-valued properties in several notes; they may hold wikilinks, aliased links, plain strings or a single comma-separated string.
- Rule: write plain values unless the target expects links. Strip link syntax down to the display text (the alias if present). Do not leave links that point to notes or canvases which do not exist.

## Dates

- Symptom: dates turn into nonsense, swap day and month, or lose their time zone.
- Check: sample dates from each source property. Forms seen: ISO date, ISO timestamp, `dd.mm.yyyy`, year only, year and month only, free text, `null`, empty. Note whether a date format setting changes how the plugin writes them.
- Rule: parse with the format you verified, and write only full dates in the form the note format gives. Hoard reads nothing else as a date, so a year or a year and month alone is left out, never padded with an invented day or month. Report values you could not parse.

## Data outside notes

- Symptom: the notes are migrated but watch history, episode progress, reviews or lists are missing.
- Check: look in the source plugin's folder under `.obsidian/plugins/` (the config folder may be renamed; use the one the vault has) for `data.json` and any other JSON files, and compare the entry count there with the note count. Some plugins mirror a summary into notes while the real data stays in JSON. Also check other places: other notes embedding code blocks of the plugin, and settings that define custom types or statuses.
- Rule: read the JSON as well as the notes, treat it as the primary source when it is richer, and merge by a stable identifier. Never edit the source plugin's files. Do not assume a note holds everything its card showed.

## Media Hoard does not hold

- Symptom: games, music, wiki articles, board games or videos appear in the source vault.
- Check: list the kinds and counts present in the source before writing anything.
- Rule: migrate only the kinds the target supports (movies, series, anime, comics including manga, manhwa and webtoons, books). Leave the others untouched in the source, do not force them into a nearby type, and tell the user how many entries were left behind and why.

## Secrets

- Symptom: API keys, tokens, account ids or session cookies appear in data you are reading or copying.
- Check: scan the source plugin's `data.json` and settings for keys, tokens, usernames and ids of connected services (TMDB, OMDb, Trakt, Steam, PlayStation, AniList, MyAnimeList and similar).
- Rule: never copy secrets into notes, reports, logs or chat output. Do not read more of such files than needed. If the user wants a key carried over, tell them to enter it in the target's own settings.

## Duplicate names

- Symptom: two entries collapse into one file, a note is overwritten, or a re-run creates copies.
- Check: group source entries by normalised title and year. Remakes, same-named series and movies, and a movie and its series share titles. File names also lose characters that are illegal in paths, and some systems treat names as case-insensitive.
- Rule: never overwrite an existing note. Use year or type to disambiguate names, make the run repeatable (same input, same result, no new copies), and match existing target entries by a stable id when one exists before falling back to the title.
