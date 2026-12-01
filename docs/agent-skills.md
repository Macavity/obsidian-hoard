---
type: Decision
title: Agent skills
description: How Hoard ships and installs its agent skill hoard-migrate, and why it is embedded, analysis-driven and installed only on a click.
source:
  - src/modules/agent-skills/services/bundledSkills.ts
  - src/modules/agent-skills/services/SkillInstaller.ts
  - src/modules/agent-skills/services/skillInstallAction.ts
  - src/modules/agent-skills/domain/targets.ts
  - src/modules/agent-skills/domain/skillState.ts
  - src/modules/agent-skills/ui/InstallSkillsModal.ts
  - src/modules/settings/ui/agentRows.ts
  - src/app/skillNoteFormat.test.ts
  - skills/hoard-migrate/SKILL.md
  - esbuild.config.mjs
source_commit: f99f1aa6787879068fcb2cfd8d61796ffed30287
---

# Agent skills

Hoard ships one agent skill, `hoard-migrate` (`skills/hoard-migrate/`: `SKILL.md` plus `references/note-format.md`, `pitfalls.md`, `known-sources.md`). It is text for a coding agent working in the vault and moves titles from another media plugin into Hoard notes. The plugin only installs it. Module `agent-skills` (zone in `.fallowrc.json`, imports only `shared`) owns the install; the settings group "Agents" ([`agentRows.ts`](../src/modules/settings/ui/agentRows.ts)) holds the button and shows the state.

## How it fits together

- `services/bundledSkills.ts` imports the four markdown files as strings (esbuild `loader: { ".md": "text" }`, typed in `src/shared/md.d.ts`; vitest has a matching plugin). `bundledSkills(version)` replaces `{{hoard-version}}` in every file with the plugin version. `SKILL.md` is written last, so an interrupted install never reads as current.
- `services/SkillInstaller.ts` writes every file through `vault.adapter` (reaches dot folders on desktop and phone), creating folders segment by segment. A target that fails does not stop the others; each gets a `TargetOutcome`. `state(targets)` reads `SKILL.md` of each valid target.
- `domain/skillState.ts` reads `metadata.version` from the frontmatter: no `SKILL.md` is `missing`, same version `current`, anything else (even unreadable) `outdated`; overall state is `outdated` if any is, else `current` if any is.
- `services/skillInstallAction.ts` is the action behind the button: dialog, install, remember targets, report. A call while one runs does nothing; `stop()` (on unload, from `compose.ts`) stops a running install after the file in flight.
- `ui/InstallSkillsModal.ts` offers `.agents/skills` and `.claude/skills` as checkboxes plus one free folder. Nothing stored yet: only `.agents/skills` is ticked. Install is disabled while the free text is refused or nothing is selected.
- `ui/createSkillInstall.ts` builds it for `app`; `src/app/wiring/compose.ts` calls it and `agentActions` (`wiring/settings.ts`) hands `install`/`status` to the settings row; `notices.showSkillsInstalled` shows the per-target result.

## Decisions

- **Embedded.** A release ships `main.js`, `manifest.json` and `styles.css`; a guide that stays in the repository never reaches a vault. The skill is bundled into `main.js` and written on request. Its version is the plugin version, which is how the row tells not installed, up to date and update available (the button reads "update" for `outdated`).
- **Analysis-driven.** Source plugins change independently of Hoard and every vault configures them differently, so a mapping table would be wrong within a release. The skill has the agent inspect the vault and propose a mapping the user confirms before anything is written; `known-sources.md` gives only dated hints. What the skill states in full is Hoard's own format (`note-format.md`), which the plugin controls.
- **What the skill may do** (`SKILL.md` rules): only the five types `Movie`, `Series`, `Anime`, `Comics`, `Books`; the source is read-only; existing Hoard values win; property names only as in `note-format.md`; no calculated values; secrets never leave the source. For the base file it creates a minimal `Hoard.base` (step 5) only when none exists and otherwise only adds vocabulary the mapping needs, leaving every other byte; an invalid `hoard:` block stops the run.
- **Nothing is written or updated without a click.** No auto-update: an agent skill is instructions the user's agent will follow, so replacing it silently would change what that agent does.
- **Targets are vault-relative.** `resolveTarget` folds `.`/`..`, rejects empty, absolute (`/…`, `~`, a colon in any segment), a `..` climbing out, a NUL byte and the vault root itself. It guards every write: `SkillInstaller` resolves again before writing, and `readTargets` re-validates stored values.
- **Chosen targets are remembered per device**, under the key `agentSkillTargets` in the device-local `LocalStore` (plugin `data.json`), not in the base file: which agent a person uses is a fact about the machine. Only targets that were written successfully are stored; with none stored, `status()` is `missing`.

## Tests that bind the skill text to the code

The skill names properties and settings keys the code owns, so tests fail when they drift (property and key names only; a new Type or Status still needs the text updated by hand):

- `src/app/skillNoteFormat.test.ts`: `note-format.md` lists exactly the properties, comic properties, book properties, volume fields, season fields, comic, book and watchlist statuses, `hoard:` block keys and source kinds the code has; its minimal base reads without falling back; its watchlist, comic and book examples pass the real entry readers (comics: one per mode; the book also yields its work id and page progress).
- `src/modules/agent-skills/services/skillClosed.test.ts`: bundled files link only to bundled files, do not point into `src/`, `docs/` or the repository, and `SKILL.md` has the frontmatter and the seven steps in order, and its description names every kind Hoard holds (books included).
- `test/skillSources.test.ts`: `known-sources.md` has exactly the five plugins, four labelled fields each, no tables; `pitfalls.md` has the required sections (book ids and pages included).

End to end, `test/e2e/specs/agentSkills.e2e.mjs` covers dialog, install and the "up to date" row.

Related: [settings](settings.md), [note format](note-format.md), [module cut](module-cut.md).
