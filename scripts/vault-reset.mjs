// Restores this checkout's hoard-test-vault/ to HEAD, removes untracked files and, from a worktree, mirrors the result into the
// registered vault (the main checkout's hoard-test-vault). Obsidian's local state (plugins/, themes/, workspace*.json, cache, .trash)
// stays. A running Obsidian picks up the restored appearance.json itself and switches back to the default theme.
// Also writes the versioned plugin seed (scripts/fixtures/hoard-data.json) into the folder the vault's plugin link points to
// (falling back to this checkout's dist/).
// Refuses (exit 1, nothing touched) when that would delete untracked files git cannot restore: untracked fixture files of this
// checkout, or, when mirroring, untracked files of the registered vault that have no fixture at the same path. Move them away,
// version them, or pass --force to delete them anyway.
// All of it runs with the plugin disabled, so it neither reacts to the changed files nor flushes over the seed, and the plugin
// only comes back once Obsidian's index matches the disk.
import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { join } from "node:path";
import { FIXTURES, REPO, VAULT_PATH } from "./lib/cli.mjs";
import { withPluginDisabled } from "./lib/plugin-toggle.mjs";
import { pluginDataDir, writeSeed } from "./lib/seed.mjs";
import { waitForVaultIndex } from "./lib/vault-index.mjs";
import { lostUserFiles, syncVault } from "./lib/vault-sync.mjs";

const LIST_MAX = 20;
if (!process.argv.includes("--force")) {
    const { checkout, mirror } = lostUserFiles(FIXTURES, VAULT_PATH);
    const lines = [...checkout.map((f) => `${join(FIXTURES, f)}`), ...mirror.map((f) => `${join(VAULT_PATH, f)}`)];
    if (lines.length > 0) {
        console.error(`vault:reset would delete ${lines.length} untracked file(s) that git cannot restore:`);
        for (const l of lines.slice(0, LIST_MAX)) console.error(`  ${l}`);
        if (lines.length > LIST_MAX) console.error(`  ... and ${lines.length - LIST_MAX} more`);
        console.error("Nothing was changed. Move them away, version them, or run `pnpm vault:reset --force` to delete them.");
        process.exit(1);
    }
}

const git = (...a) => execFileSync("git", a, { cwd: REPO, stdio: "inherit" });
const target = pluginDataDir(VAULT_PATH, join(REPO, "dist"));
await withPluginDisabled(async (live) => {
    git("restore", "--source=HEAD", "--staged", "--worktree", "--", "hoard-test-vault");
    git("clean", "-fdq", "--", "hoard-test-vault");
    if (realpathSync(VAULT_PATH) !== realpathSync(FIXTURES)) syncVault(FIXTURES, VAULT_PATH);
    writeSeed(target);
    if (live) await waitForVaultIndex();
});
console.log(`hoard-test-vault reset${realpathSync(VAULT_PATH) === realpathSync(FIXTURES) ? "" : ` and mirrored into ${VAULT_PATH}`}; plugin data seeded in ${target}`);
