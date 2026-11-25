# Watchlist

The `watchlist` module owns `Movie`, `Series` and `Anime`. This page holds the decisions behind its behaviour; how it is built is in the code.

## Careful writing

The note is the record and belongs to the user, so a write changes as little as possible.

- **Only what the edit changed.** A save compares the state the edit started from with the new one and writes only the properties that differ. Everything else in the note stays, unknown properties included.
- **A stale view overwrites nothing.** A value changed from outside in the meantime keeps its new value unless the view changed that same value.
- **`Seasons` is patched in place**, field by field on the note's own objects, so fields and texts the plugin could not read survive.
- **The body is the user's.** Only the text under `## Notes` is replaced, and only when it was changed here.
- **Episode clicks are bundled** into one write after a short pause, and written at once when the view closes or the plugin unloads.
- **Renames go through Obsidian's file manager**, so links follow. A taken name keeps the old file name and says so.
- **A write that fails is never silent.** The user gets a notice, no success message appears, and the dialog stays open.

## Status rules

- **Set by hand, status is independent of the episodes.** Picking "Completed" leaves the episodes and the finish date alone.
- **Episode-driven completion** is a setting: ticking the last counting episode completes the entry, unticking one of a completed entry sets it back to "Watching". It runs only on episode changes, never on read.
- **"Completed" clears the priority.**
- **"To be released"** is set once, when a future release date is entered. Nothing re-evaluates it later: the user may change the status or the date at any time, and the plugin does not interfere. It cannot be picked by hand.

## Reading errors

A failure while reading the notes or the settings never leaves the user without the view: it stays registered and usable, empty if need be, and a notice says what happened.
