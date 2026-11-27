# Welcome

This vault is the test vault for the Hoard plugin. It holds the fixtures used in development, smoke tests and screenshots; it is not a personal vault.

## Fixtures

`Hoard/Hoard.base` carries the synced settings in its `hoard:` block, next to foreign keys and a hand-added key (smoke spec `settingsToggle`).

Watchlist notes under `Hoard/`:

- `Movie/Heat`, `Series/Severance`, `Anime/Frieren`: one complete note per type.
- `Movie/Unseen`: a film not seen yet.
- `Series/Minimal Entry`: a single property; everything else reads as default.
- `Movie/Unreadable Value`: `Rating` holds text; only that field falls back.
- `Movie/Broken Properties`: invalid YAML; skipped without a notice.
- `Series/Two Seasons`: skipped episodes and an unreleased season.
- `Series/Almost Done`: one episode left.
