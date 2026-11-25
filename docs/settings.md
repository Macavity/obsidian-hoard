# Settings and sync

Every setting syncs. They live in the `hoard:` block of the base file `<root>/Hoard.base` (`SHARED_SETTING_KEYS` in `src/modules/settings/domain/defaults.ts` is all keys of `HoardSettings`). Two devices on one vault read and write the same notes, so they need the same vocabulary, colours and behaviour; there is no device-only setting.

Only UI state such as collapsed seasons stays on the device (`data.json` through `LocalStore`). Secrets would go to Obsidian's secret storage (`SecretStore`), but nothing uses a secret yet: `SecretStore` is copied code and not wired.

## The settings

Status colours, type colours, priorities (name and colour), five rating tiers (label and colour), season palette, half stars, episode numbering (absolute or per season), auto-completion on the last episode, finish date set automatically, date format (European, American, ISO), card size on desktop and on the phone (steps -3..3), card text under or inside the card, coloured type badges, create folders automatically.

- Type names and status names are fixed; only their colours are settings. Priorities and rating tier labels are the user's own and are shown as written, never translated.
- The last priority and the last palette colour cannot be removed: an empty list would read back as the default.
- The settings tab uses Obsidian's declarative settings API; its colour picker is Obsidian's.

## The base file

- **Deferred creation.** A fresh install writes nothing at start, not even when the view or the settings tab is opened. The base file (and the root folder) is created by the first real write: a changed setting or a first note.
- **Adoption on a second device.** Until its own base exists, the plugin watches for a base with a `hoard:` block to sync in. When one appears, also in the moment the plugin was about to write its own, it takes over that root folder and those settings and reads the entries again; no second base is created.
- **Base in the vault root.** The root is then the vault root itself: entries lie in `Movie/`, `Series/`, `Anime/` at the top of the vault, and the folder filter is `file.inFolder("/")` (the whole vault; `""` counts as the same). Obsidian's `normalizePath` returns `/` for the vault root; `VaultLayout` stores it as `''`.
- **Only its own block.** A settings change rewrites only the `hoard:` block; the rest of the file (filters, views) stays byte-identical. A base without a folder filter gets a notice.
- **The file wins.** Changes from outside apply at once. A broken value falls back to its default per key. A colour must be a hex colour (`#rgb`, `#rrggbb`, either with alpha; the colour control writes `#rrggbb`); any other value takes the default of that entry: the default colour of that status, type, rating tier or palette place, of the default priority with the same name, else the neutral grey (`NEUTRAL_COLOR` in `src/shared/domain/color.ts`). An unreadable block is never overwritten; a save is refused with a notice.
- An open settings tab does not redraw for a change synced in while it is open.

## Device data

`data.json` holds only UI state. Data written by a newer plugin version is never overwritten: the store keeps changes for the session only and a lasting notice says so.
