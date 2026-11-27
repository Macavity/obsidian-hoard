# Settings and sync

Every setting syncs: all of them live in the `hoard:` block of the base file in the root folder. Two devices on one vault read and write the same notes, so they need the same vocabulary, colours and behaviour. The only exceptions are secrets and UI state such as collapsed sections, which stay on the device.

## The base file

- **Nothing is created at start.** A fresh install writes no file until the first real write, a changed setting or a first note. Opening the view must not leave traces in a vault.
- **A second device adopts, it does not create.** While it has no base of its own, the plugin takes over a base that syncs in, with its root folder and settings, so two devices never end up with two bases.
- **Only its own block.** The rest of the base file (filters, views) belongs to the user and stays byte-identical.
- **The file wins.** Changes from outside apply at once; a broken value falls back to its default, and a block the plugin cannot read is never overwritten.

## Sources

The Tenrai endpoint syncs with the base file like every setting. The keys (TMDB, OMDb, Comic Vine, Tenrai) stay in Obsidian's secret storage on the device and are never written to the base file or the plugin data. A key the device cannot store lives for the session only.
