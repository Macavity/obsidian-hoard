// What a run hands to the sandboxed Obsidian, written once before the workers start: the plugin as built, and the
// fixture vault without the state a developer's own Obsidian leaves in it.
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { writeSeed } from "../../scripts/lib/seed.mjs";

/** Git-ignored in the fixture vault: a linked or installed plugin, themes, the workspace, caches, the trash. */
const LOCAL_STATE = [/^\.obsidian\/(plugins|themes|cache)(\/|$)/, /^\.obsidian\/workspace[^/]*\.json$/, /^\.trash(\/|$)/, /(^|\/)\.DS_Store$/];

const fresh = (dir) => {
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
};

/** The plugin as Obsidian installs it: the build from `dist` plus the versioned seed as data.json. */
export function stagePlugin(dist, target) {
    fresh(target);
    for (const f of ["main.js", "manifest.json", "styles.css"]) cpSync(join(dist, f), join(target, f));
    writeSeed(target);
}

/**
 * The fixtures as they are in the working tree, uncommitted notes included, but without local Obsidian state: a plugin
 * folder linked by `pnpm vault:link-test` would dangle in the copy the service makes and stop the plugin's install.
 */
export function stageVault(source, target) {
    fresh(target);
    cpSync(source, target, {
        recursive: true,
        filter: (path) => {
            const inVault = relative(source, path).split(sep).join("/");
            return !LOCAL_STATE.some((p) => p.test(inVault));
        },
    });
}
