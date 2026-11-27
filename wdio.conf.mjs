// Spike: runs the e2e specs in a sandboxed Obsidian that wdio-obsidian-service downloads itself. No registered vault needed.
// Every spec runs twice: desktop and phone emulation (360x800, DPR 2).
import { cpSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import * as path from "node:path";
import { env } from "node:process";
import ObsidianReporter from "wdio-obsidian-reporter";
import { writeSeed } from "./scripts/lib/seed.mjs";

/** Downloaded Obsidian versions (about 650 MB), shared by every checkout and worktree. Read before HOME is replaced below. */
const cacheDir = env.OBSIDIAN_CACHE ?? path.join(homedir(), ".obsidian-cache");
/** Per checkout and outside git, eslint and fallow. */
const work = path.resolve("node_modules", ".cache", "hoard-wdio");
/** The plugin as Obsidian installs it: the build from dist/ plus the versioned seed as data.json. */
const pluginDir = path.join(work, "plugin");
const vault = "hoard-test-vault";

// Obsidian's CLI listens on $HOME/.obsidian-cli.sock; a sandboxed instance would replace and then remove the socket of
// the user's own Obsidian. A HOME of its own keeps the two apart.
const home = path.join(work, "home");
mkdirSync(home, { recursive: true });
if (env.WDIO_KEEP_HOME !== "1") env.HOME = home;

mkdirSync(pluginDir, { recursive: true });
for (const f of ["main.js", "manifest.json", "styles.css"]) cpSync(path.join("dist", f), path.join(pluginDir, f));
writeSeed(pluginDir);

const obsidianOptions = { appVersion: "latest", installerVersion: "latest", plugins: [pluginDir], vault };

/** @type {WebdriverIO.Config} */
export const config = {
    runner: "local",
    framework: "mocha",
    specs: ["./test/e2e/wdio/specs/**/*.e2e.mjs"],
    maxInstances: Number(env.WDIO_MAX_INSTANCES || 1),
    capabilities: [
        { browserName: "obsidian", "wdio:obsidianOptions": obsidianOptions },
        {
            browserName: "obsidian",
            "wdio:obsidianOptions": { ...obsidianOptions, emulateMobile: true },
            "goog:chromeOptions": { mobileEmulation: { deviceMetrics: { width: 360, height: 800, pixelRatio: 2 } } },
        },
    ],
    services: ["obsidian"],
    reporters: [ObsidianReporter],
    mochaOpts: { ui: "bdd", timeout: 120 * 1000 },
    waitforInterval: 250,
    waitforTimeout: 10 * 1000,
    logLevel: "warn",
    cacheDir,
    injectGlobals: false,
    // wdio 10 rejects a selector with several matches; the steps mean "the first", as querySelector does
    strictSelectors: false,
};
