# Agent skills

Hoard ships one agent skill, `hoard-migrate`, that moves a user's titles from another plugin into Hoard notes. The skill is text for a coding agent working in the vault; the plugin only installs it. The `agent-skills` module owns the install, the settings group "Agents" holds the button.

## Why embedded

A release ships only `main.js`, `manifest.json` and `styles.css`. A guide that lives in the repository never reaches a vault, so the skill (`skills/hoard-migrate/`: `SKILL.md` and `references/`) is bundled into `main.js` as text and written out on request. The version in its `metadata` is the plugin version, which is how the settings row tells "not installed", "up to date" and "update available".

## Why analysis-driven

The source plugins change independently of Hoard, and every vault configures them differently. A mapping table would be wrong within a release. So the agent inspects the vault and proposes a mapping to the user, and the per-plugin file (`references/known-sources.md`) gives only dated hints on where to look. What the skill describes in full is Hoard's own format, which the plugin controls.

## What the skill may do

- **Only movies, series, anime and comics.** Hoard holds nothing else, so nothing else migrates.
- **Source notes stay untouched.** The agent writes new Hoard notes next to them.
- **`Hoard.base`:** an agent may create and pre-fill it when there is none, and only add to an existing one. The user's own filters and views stay as they are (see `settings.md`).

## Install

- **Nothing is written or updated without a click.** No auto-update: the row shows the state and the user decides. An agent skill is instructions the user's agent will follow, so replacing it silently would change what that agent does.
- **Targets:** the dialog offers `.agents/skills` (ticked) and `.claude/skills`, and one free folder. Anything absolute or leaving the vault is refused, as that guards every write. Files go through `vault.adapter`, which reaches dot folders on desktop and phone.
- **The chosen targets are remembered per device** in the plugin data, not in the base file: which agent a person uses is a fact about the machine.

## Tests that bind the text to the code

The skill describes properties and settings keys that the code owns, so tests fail when the two drift apart: `src/app/skillNoteFormat.test.ts` (note properties, comic properties, volume fields, comic statuses, base block keys, and the comic examples read by the real comic reader, one per mode), `src/modules/agent-skills/services/skillClosed.test.ts` (the skill files reference nothing outside themselves) and `test/skillSources.test.ts` (the source hints). They catch property and key names only; a new Type or Status would still need the text updated by hand.
