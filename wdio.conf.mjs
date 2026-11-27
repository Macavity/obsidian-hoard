// Runs the e2e specs in a sandboxed Obsidian that wdio-obsidian-service downloads itself. No registered vault needed.
// Every spec runs twice: desktop and phone emulation (360x800, DPR 2).
import { cpSync, mkdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import * as path from "node:path";
import { env } from "node:process";
import ObsidianReporter from "wdio-obsidian-reporter";
import { writeSeed } from "./scripts/lib/seed.mjs";
import { frontApp, giveFocusBack } from "./test/e2e/wdio/focus.mjs";
import { shot } from "./test/e2e/wdio/support.mjs";

// This file is evaluated in the launcher and again in every worker, which inherits the replaced HOME: the user's real
// home is kept in the environment by the first evaluation.
env.HOARD_REAL_HOME ??= homedir();
const realHome = env.HOARD_REAL_HOME;

/** Downloaded Obsidian versions (about 650 MB), shared by every checkout and worktree. */
const cacheDir = env.OBSIDIAN_CACHE ?? path.join(realHome, ".obsidian-cache");
/** Per checkout and outside git, eslint and fallow. */
const work = path.resolve("node_modules", ".cache", "hoard-wdio");
/** The plugin as Obsidian installs it: the build from dist/ plus the versioned seed as data.json. */
const pluginDir = path.join(work, "plugin");
const vault = "hoard-test-vault";

// Obsidian's CLI listens on $HOME/.obsidian-cli.sock, whatever its settings say. A sandboxed instance would replace and,
// on exit, remove the socket of the user's own Obsidian, which then no longer answers `obsidian …` until it is restarted.
// A HOME of its own keeps the two apart; onComplete fails the run should the user's socket change anyway.
const home = path.join(work, "home");
mkdirSync(home, { recursive: true });
env.HOME = home;
const CLI_SOCKET = path.join(realHome, ".obsidian-cli.sock");

/** Identity of the user's CLI socket: inode and creation time, or "none". */
function socketId() {
    try {
        const s = statSync(CLI_SOCKET);
        return `${s.ino}:${s.birthtimeMs}`;
    } catch {
        return "none";
    }
}

/** Once, in the launcher: workers evaluate this file too and would write the same files at the same time. */
function stagePlugin() {
    mkdirSync(pluginDir, { recursive: true });
    for (const f of ["main.js", "manifest.json", "styles.css"]) cpSync(path.join("dist", f), path.join(pluginDir, f));
    writeSeed(pluginDir);
}

const obsidianOptions = { appVersion: "latest", installerVersion: "latest", plugins: [pluginDir], vault };
/** A covered window must keep painting: animations and scroll events depend on frames. */
const KEEP_PAINTING = ["--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--disable-features=CalculateNativeWinOcclusion"];
let socketBefore = "none";

let frontBefore = null;

/** @type {WebdriverIO.Config} */
export const config = {
    runner: "local",
    framework: "mocha",
    specs: ["./test/e2e/wdio/specs/**/*.e2e.mjs"],
    maxInstances: Number(env.WDIO_MAX_INSTANCES || 1),
    capabilities: [
        { browserName: "obsidian", "wdio:obsidianOptions": obsidianOptions, "goog:chromeOptions": { args: KEEP_PAINTING } },
        {
            browserName: "obsidian",
            "wdio:obsidianOptions": { ...obsidianOptions, emulateMobile: true },
            "goog:chromeOptions": { args: KEEP_PAINTING, mobileEmulation: { deviceMetrics: { width: 360, height: 800, pixelRatio: 2 } } },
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
    onPrepare: () => {
        stagePlugin();
        socketBefore = socketId();
    },
    beforeSession: () => {
        frontBefore = frontApp();
    },
    /**
     * Obsidian takes the focus when it starts. Its window stays where it is (a hidden one stops answering), but the app
     * that had the focus gets it back. WDIO_SHOW=1 leaves Obsidian in front.
     */
    before: () => {
        if (env.WDIO_SHOW !== "1") giveFocusBack(frontBefore);
    },
    /** A failed test leaves a picture of where it stopped. */
    afterTest: async (test, _context, { passed }) => {
        if (!passed) await shot(test.parent, "failed").catch(() => {});
    },
    onComplete: () => {
        const after = socketId();
        if (after !== socketBefore) throw new Error(`The run replaced or removed ${CLI_SOCKET} (${socketBefore} -> ${after}): restart Obsidian to get its CLI back.`);
    },
};
