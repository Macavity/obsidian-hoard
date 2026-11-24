# Release

## Licence

MIT, sole copyright of the author. The repo contains no third-party code and names no predecessor project, neither in `LICENSE` nor in the README, code, comments, docs or test data.

This holds only under two rules:

- A file with third-party upstream lines is never copied (see `copy-list.md`).
- Rewriting means writing from the description of the behaviour, not rephrasing the old file.

## Versions

- The first version of the new code is `0.5.0`; the count continues from the unpublished predecessor so the author's devices stay on the same plugin. `versions.json` starts at `0.5.0`.
- **While the version is 0.x, breaking changes are allowed.** Note format, folder layout, settings and identifiers may change between minor versions without migration code. What breaks is listed under its own heading in the changelog.
- **`1.0.0` means:** the most important features are there, and from then on every change of the note format needs a migration. The author releases the step to 1.0 explicitly; it does not follow from a task.

## Channels

- The release tooling of the earlier version is taken over: stable releases through `manifest.json`, betas as GitHub pre-releases for BRAT. Whether a release gets a beta first is chosen per release.
- Below 1.0 the plugin is installed from GitHub releases only.
- The plugin is submitted to the community directory with stable `1.0.0`, not earlier.

## Repository

Before the first release the old `obsidian-hoard` repo is renamed and archived, and this repo takes its name. Devices that follow the old repo through BRAT then receive the new plugin without a change. The first release replaces the old plugin on those devices, and notes of the old plugin are not read.

## Terms of the data sources

- The plugin is free and open source: no paid features, no ads.
- A key is always the user's own. The plugin ships no key, not even as a default.
- The README has one section "Data sources": per source the link, the required notice, and the statement that the user accepts the terms of the source with his key (non-commercial for TMDB, Comic Vine and OMDb). Sources without a key and without published terms are marked there as unofficial, with no promise of availability.
- The plugin has no expiry or deletion of stored data. Notes are the user's data. The README mentions TMDB's limit on caching.
