// Mirrors the versioned fixtures of one checkout into the registered test vault, keeping Obsidian's local state.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, readdirSync, realpathSync, rmSync } from "node:fs";
import { basename, join, relative, sep } from "node:path";

/** Paths inside the vault that belong to the running Obsidian, never to the fixtures (mirrors .gitignore). */
export function isLocalState(rel) {
    const p = rel.split(sep).join("/");
    const under = (dir) => p === dir || p.startsWith(`${dir}/`);
    return under(".trash") || under(".obsidian/plugins") || under(".obsidian/themes") || under(".obsidian/cache") || /^\.obsidian\/workspace[^/]*\.json$/.test(p);
}

/** Deletes everything at the top level and inside `.obsidian` of `vault` that is not local state. */
function removeStale(vault) {
    for (const rel of ["", ".obsidian"]) {
        const dir = join(vault, rel);
        if (!existsSync(dir)) continue;
        for (const name of readdirSync(dir)) {
            const entry = rel ? join(rel, name) : name;
            if (entry === ".obsidian" || isLocalState(entry)) continue;
            rmSync(join(vault, entry), { recursive: true, force: true });
        }
    }
}

/** Makes `vault` contain exactly the files of `source`, except local state. `vault` must be a `hoard-test-vault` directory; so must
 * `source` unless `requireSourceName` is false (scenario vaults). */
export function syncVault(source, vault, { requireSourceName = true } = {}) {
    for (const [dir, named] of [[source, requireSourceName], [vault, true]]) {
        if (named && basename(dir) !== "hoard-test-vault") throw new Error(`refusing to sync ${dir}: not a hoard-test-vault directory`);
        if (!existsSync(dir)) throw new Error(`${dir} does not exist`);
    }
    removeStale(vault);
    cpSync(source, vault, { recursive: true, filter: (src) => !isLocalState(relative(source, src)) });
}

/** Copies `source/.obsidian/plugins/<pluginId>/` into the vault, replacing it, although plugins are local state. No-op without one. */
export function copyPluginData(source, vault, pluginId) {
    const from = join(source, ".obsidian", "plugins", pluginId);
    if (!existsSync(from)) return;
    const to = join(vault, ".obsidian", "plugins", pluginId);
    rmSync(to, { recursive: true, force: true });
    cpSync(from, to, { recursive: true });
}

/** Files of `vault` that git does not version (ignored ones excluded), relative to it with `/`. Outside a git repository every file counts. */
export function untrackedFiles(vault) {
    if (!existsSync(vault)) return [];
    try {
        const out = execFileSync("git", ["ls-files", "--others", "--exclude-standard", "-z", "--", "."], { cwd: vault, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
        return out.split("\0").filter(Boolean);
    } catch {
        return readdirSync(vault, { recursive: true, withFileTypes: true })
            .filter((e) => e.isFile())
            .map((e) => relative(vault, join(e.parentPath, e.name)).split(sep).join("/"));
    }
}

/**
 * What a vault reset would destroy that git cannot bring back: `checkout` are this checkout's untracked fixture files (git clean),
 * `mirror` the untracked files of the registered vault that the mirroring replaces, i.e. those without a fixture at the same path.
 * Obsidian's local state is never reported. `mirrorUntracked` is null when there is no mirroring.
 */
export function findUserFiles({ untracked, mirrorUntracked = null, inFixtures }) {
    const checkout = untracked.filter((rel) => !isLocalState(rel)).sort();
    const mirror = (mirrorUntracked ?? []).filter((rel) => !isLocalState(rel) && !inFixtures(rel)).sort();
    return { checkout, mirror };
}

/** `findUserFiles` for a reset of `fixtures` that mirrors into `vault` (the same directory: no mirroring). */
export function lostUserFiles(fixtures, vault) {
    const mirrored = existsSync(vault) && realpathSync(vault) !== realpathSync(fixtures);
    return findUserFiles({
        untracked: untrackedFiles(fixtures),
        mirrorUntracked: mirrored ? untrackedFiles(vault) : null,
        inFixtures: (rel) => existsSync(join(fixtures, rel)),
    });
}
