# Watchlist

The `watchlist` module owns `Movie`, `Series` and `Anime`: the Watchlist tab with its card grid, the detail view with inline editing and progress, the edit form and adding by hand. Rules about progress, status and dates are pure functions in `src/modules/watchlist/domain/`; `WatchlistReader` holds the entries, `WatchlistWriter` writes the notes.

## Careful writing

The note is the record, so a write changes as little as possible (`WatchlistWriter`, `shared/storage`).

- **Only changed properties.** A save gets the state the edit started from and the new state, and writes only the keys that differ between the two, plus `Date Modified`. A key whose new value is empty is removed. Everything else in the note, unknown properties included, stays.
- **Stale copy.** A view that shows an old state writes only what it changed; a field changed from outside in the meantime keeps its new value. The next save from the same view starts from what it wrote, so nothing is sent twice.
- **Raw `Seasons` patching.** `Seasons` is patched on the note's own objects, field by field: unknown fields, unreadable range texts and elements the reader skipped stay. Only a list that does not match the read state (missing, implied by `Total Episodes`, unreadable) is written as a whole.
- **Body.** The text under `## Notes` is replaced only when it was changed here; the rest of the body is never touched.
- **Queued episode writes.** Episode clicks are queued and written once after a short pause; closing the view and unloading the plugin write the queue at once. Writes run one after another, each on the note the one before left. A click made while a queued write is still running builds on what that write writes, not on the reader's older state, so taking an episode back right away is not lost. `flush` also waits for writes already running, so a save from the detail view starts from the written state.
- **Rename.** A changed name or Type moves the note through Obsidian's file manager, so links follow. A taken target keeps the old file name, with a notice. File names are made valid on every system.
- **Failed writes are visible.** Invalid YAML (Obsidian throws a `YAMLParseError`): nothing is written, notice `invalid-yaml`. Any other failure of the frontmatter update: notice `write-failed`. A note that is gone: `edit-lost`. A note that cannot be created: `create-failed`, nothing left behind. `save` returns `{ id, ok }`; `ok` is false when nothing was written, and `create` returns null. The views then show no success notice, the edit and add dialogs stay open, and the detail view keeps showing what the note holds.
- **An entry the reader dropped** (its properties became invalid YAML, or it was renamed or deleted outside) is still edited from the detail view, the edit form and the episode grid on the last state shown, so the writer can report why it cannot write.
- The writer shows no UI itself; it reports codes that `src/app/notices.ts` turns into text.

## Status rules

- **Set by hand, status is independent of the episodes.** Picking "Completed" in the pill leaves the episodes and the finish date alone.
- **Episode-driven completion.** With auto-completion on, ticking the last counting episode sets "Completed" (and the finish date, when that setting is on). Unticking one of a "Completed" entry sets "Watching" and clears the finish date. These run only on episode changes, never on read. A series with no counting episodes never auto-completes.
- **"Completed" clears the priority**, whether set in the pill or reached by progress.
- **"To be released"** is set once, when a full future release date is entered. Clearing the date, a past date or the date passing never change the status, and nothing re-evaluates it later. It is not offered in the status pill.
- A film has no episodes: one button marks it watched or not.

## Reading errors

A failure while reading the notes at start is logged and shown once; the view, its command and the settings tab stay registered and usable. When the start fails earlier (the settings cannot be loaded), the view, its ribbon entry and its command are still registered: an empty watchlist on the default settings, whose "+" repeats the notice (`registerEmptyView` in `src/app/wiring/compose.ts`).
