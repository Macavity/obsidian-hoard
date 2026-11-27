# Comics

The `comics` module owns `Comic`, stored in `Comics/`. This page holds the decisions that the code cannot explain. Careful writing, the "Recently …" rules, bulk runs and the status rule "To be released is set once" are the same as in `watchlist.md`.

## One Type, the source follows the id

- **Manga, manhwa, manhua, western comics and webtoons are one Type, `Comic`.** What a work is called is the Category, freely set. The source of its data is not decided by the Type but by the ids the entry has (`MAL ID`, `Comic Vine ID`, `Wikidata ID`); an entry may have several, and every one is asked.
- **No automatic Category beyond the add dialog.** The Source kind of a source prefills the Category when a comic is added; nothing is rewritten later.

## Chapters or volumes

- **Per entry, one of the two.** Online readers only know chapters, so chapters are the default; a volume has no chapters of its own, and nothing converts between the two.
- **The mode is whether the note has `Volumes`.** A property of its own could contradict the list.
- **Volumes win.** A note with volumes and a chapter counter counts its volumes; the chapter counter stays in the note, untouched.
- **Switching to volumes** creates `Volume 1…N` and keeps the chapter counter. **Switching to chapters asks first** and removes the volumes with their read marks; nothing is converted, because there is no honest conversion.
- **Adding the first volume switches to volumes; removing the last one switches back to chapters**, with the chapter counter as it was left.
- **A volume with a future release date counts neither towards the total nor the progress** and cannot be ticked.
- **Structural volume edits do not trigger completion.** Adding, removing, renaming or re-dating a volume changes no status; only a tick, "all" or "none" does, through the same rule as a chapter click.
- **The edit form applies only the fields the user changed** since it opened, so a source refresh or a sync that lands meanwhile is kept. Choosing volumes creates at least one.
- **An unknown total shows no percentage and never completes** the comic by itself.
- **No automatic switch to `Reading`**, no automatic start date. A comic that is `Completed` and falls below its total becomes `Reading` again with an empty finish date.

## Sources

- **Totals of running series update only on an explicit refresh.** A found answer is final in the device cache, and a refresh only raises `Total Chapters` and adds volumes; it never lowers, empties or removes. Opening the detail view fetches only what is still missing. A background fetch for a missing cover writes the cover alone.
- **Adding from a hit writes the note as the form saved it.** The form starts from the source's answer; a lower total, another volume count or an emptied field is the user's choice, and the answer goes to the cache only.
- **The source's author lives in the cache, the note holds only what the user wrote.** The shown author is the note's, else the cache's. A source's author is never written to the note, so a refresh cannot overwrite a correction and the note stays the user's.
- **The cache key of a manga is `mal-manga:<id>`, never `mal:`.** MyAnimeList numbers manga and anime separately, so the same number is a different work; the watchlist's cache is another cache with `mal:`. "Already in library" is checked inside the comics only.
- **Hits are not merged by title.** Two sources may list the same series, and titles do not identify one. The one rule: a Wikidata hit whose Comic Vine id is that of a Comic Vine hit of the same search is dropped.
- **No title search for an entry without an id.** Source data is fetched only with a source id or a link that yields one ("No guessing", `data-sources.md`).

## Adding

- **One add dialog for both tabs.** The kind of the open tab is first; the other kinds follow. After adding, the detail view of the new entry opens.
- **Comic Vine without a key is named, not hidden:** the search runs with the other sources and says which was missing.

## Not built, on purpose

- Priority (a foreign `Priority` in a note is kept), chapters per volume, a "Recommended" shelf, and the hint banner with its switch (see `feature-tasks.md`).
