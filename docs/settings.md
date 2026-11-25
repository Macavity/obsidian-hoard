# Settings and sync

Every setting syncs: all of them live in the `hoard:` block of the base file `<root>/Hoard.base`. Two devices on one vault read and write the same notes, so they need the same vocabulary, colours and behaviour; there is no device-only setting.

Only UI state such as collapsed seasons stays on the device. Secrets will go to Obsidian's secret storage; nothing uses a secret yet.

## Decisions

- Type names and status names are fixed; only their colours are settings. Priorities and rating tier labels are the user's own and are shown as written, never translated.
- The last priority and the last palette colour cannot be removed: an empty list would read back as the default.
- An open settings tab does not redraw for a change synced in while it is open.

## The base file

- **Deferred creation.** A fresh install writes nothing at start, not even when the view or the settings tab is opened. The base file and the root folder are created by the first real write: a changed setting or a first note.
- **Adoption on a second device.** Until its own base exists, the plugin watches for a base with a `hoard:` block to sync in. When one appears, it takes over that root folder and those settings; no second base is created.
- **Only its own block.** A settings change rewrites only the `hoard:` block; the rest of the file (filters, views) stays byte-identical.
- **The file wins.** Changes from outside apply at once. A broken value falls back to its default, value by value. An unreadable block is never overwritten; a save is refused with a notice.

## Device data

Data written by a newer plugin version is never overwritten: changes are kept for the session only and a lasting notice says so.
