# Settings and sync

Every setting syncs: all of them live in the `hoard:` block of the base file in the root folder. Two devices on one vault read and write the same notes, so they need the same vocabulary, colours and behaviour. The only exceptions are secrets, the names they are read from, and UI state such as collapsed sections, which stay on the device.

## The base file

- **Nothing is created at start.** A fresh install writes no file until the first real write, a changed setting or a first note. Opening the view must not leave traces in a vault.
- **A second device adopts, it does not create.** While it has no base of its own, the plugin takes over a base that syncs in, with its root folder and settings, so two devices never end up with two bases.
- **Only its own block.** The rest of the base file (filters, views) belongs to the user and stays byte-identical.
- **The file wins.** Changes from outside apply at once; a broken value falls back to its default, and a block the plugin cannot read is never overwritten.

## Sources

The Tenrai endpoint syncs with the base file like every setting. The keys (TMDB, OMDb, Comic Vine, Tenrai) stay in Obsidian's secret storage on the device and are never written to the base file or the plugin data.

- **Hoard only knows the name.** Each key row is Obsidian's own secret picker: the user picks or creates a named secret there. Hoard reads the secret under that name and writes, overwrites and deletes none.
- **Names are per device.** A key has to be entered on every device anyway, and secret names can differ. The plugin data holds only what differs from the default name (`hoard-tmdb-key`, `hoard-omdb-key`, `hoard-tenrai-key`, `hoard-comicvine-key`): another name, or an empty one for a key the user unlinked. Empty data means all defaults, so an install from before the picker keeps working without a click.
- **A missing secret is no key.** The source drops out by the fallback rules, without an error or a notice at start. The row says which picked secret was not found; the name stays stored, so the source works as soon as the secret exists. Plugin data copied to another device carries the names along and lands in this case.
- **Unlinking is stored.** Clearing the picker turns the source off even while the default secret exists; falling back to the default would make the clear button do nothing.
- **No write point, so keys are compared.** Fields that waited for a key become due when the keys differ from the ones last seen: at start, after a pick, and when the settings close. A secret edited in Obsidian's keychain while the settings stay closed is used for requests at once, but waiting fields are due only at the next start.
- **A test runs on click only**, never on a pick; a pick clears the last result. Without a secret the button is disabled, except for Tenrai, which can answer without a key.
