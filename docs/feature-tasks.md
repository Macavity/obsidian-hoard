# Feature tasks

How the work after the technical framework is cut, and in which order it is built.

## Rules

- **Vertical.** A task delivers one piece of behaviour through all layers (domain, reader and writer, UI, tests) that can be tried in a vault. There are no layer tasks and no skeleton task with empty tabs.
- **Complete.** Nothing unfinished is merged. A task is merged as a whole or not at all.
- **Size.** A task is cut along what belongs together, not along what a person can review in one sitting. Agents review the code; the owner reviews their assessment and whether the central rules were kept.
- **YAGNI.** Shared code appears with the first task that needs it. The second user generalises it; nobody builds it ahead. A setting arrives with the feature that needs it.
- **Spec.** Each task gets its spec from the behaviour of the earlier version. The spec names the zone and edges of its module, the files it takes from the copy list, and acceptance criteria as observable behaviour.
- **Mobile, vault, smoke.** A task delivers its behaviour in the phone layout, its notes in the test vault and its smoke flows with screenshots (see `technical-framework.md`). Without them it is unfinished.
- **Releasable.** Every merged task leaves `main` releasable. Whether a release follows is decided per task.

## Order

The tasks follow the packages of the copy list, so each package comes over in one go with the task that first needs it.

1. **Watchlist core.** The Watchlist tab (only this tab), reading notes of `Movie`, `Series` and `Anime`, cards, detail and edit, adding by hand, progress. Settings are synchronised across devices from the start. Brings the storage package, the list windowing and the i18n engine.
2. **Adding and sources.** The add dialog, Cinemeta, Tenrai, TMDB, OMDb, key management (including the Tenrai endpoint and its optional key), the ranking per field, refresh, community rating with Rotten Tomatoes. Brings the API package and the add dialog package. Also:
    - Category is shown in the detail view, edited in the form and set when adding.
    - Credits can be added and removed by hand.
    - One "refresh all titles" action replaces the separate bulk actions for images and studios; it fills empty covers only.
    - The detail view opens after adding, always; there is no setting for it.
3. **Library functions.** Search, filter, sorting, shelves, list view, multi-select. Brings the filter package. Also:
    - Favourites, with their shelf.
    - Filter and shelf by Category.
    - A click on a credit filters the list.
    - The quick info page in the settings.
4. **Comics.** The Comics tab next to the Watchlist, in one Hoard view: notes in `Comics/`, tracked by chapters or by volumes, added by hand or from Tenrai, Comic Vine and Wikidata (one search over all three, links of MyAnimeList, AniList, Comic Vine and Wikidata), refresh per comic and for all titles, Source kind to Category in the settings. Built together with the generalisation of the list machinery out of `watchlist` (see `module-cut.md`); the Watchlist did not change. Decisions: `comics.md`.

## Decided against

- The status does not fall back to "Plan to watch" once a release date has passed. "To be released" is set once and then left to the user.
- "Recreate missing notes": the earlier version's action did nothing in practice, and the cache holds no user values to recreate a note from.
- "Rewrite all note properties": without calculated values stored in the note it only normalised spelling; the plugin is unreleased, so no note needs a format migration.
- "Create folders now" and the subfolder option, the top credits count, the support link.
- The hint banner with its switch. The total of a comic is a plain visible input field, so there is nothing for a hint to explain.

## Backlog

In scope, not cut into tasks yet, built after the four tasks above:

- Dashboard.
- The "Recommended" shelf.
- Visual regression tests, once the layout is stable.

## Synchronised settings

Settings that every device needs in order to read and write the same notes are synchronised through the vault: the vocabulary (statuses, tags) and the write behaviour. This is a core value of the plugin, not an extra. Keys stay on the device.
