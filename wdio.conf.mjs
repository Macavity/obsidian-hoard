// Runs the e2e specs in a sandboxed Obsidian that wdio-obsidian-service downloads itself. No registered vault needed.
// Every spec runs twice: desktop and phone emulation (360x800, DPR 2).
// By default every spec file gets an Obsidian of its own (the container runs several side by side). WDIO_ONE_INSTANCE=1
// runs all specs of a variant in one Obsidian instead, which test/e2e/root.mjs resets between spec files: on the host
// desktop every start takes the focus, and one start per variant is bearable where one per spec file is not.
import { mkdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import * as path from "node:path";
import { env } from "node:process";
import ObsidianReporter from "wdio-obsidian-reporter";
import { frontApp, giveFocusBack } from "./test/e2e/focus.mjs";
import { stagePlugin, stageVault } from "./test/e2e/staging.mjs";
import { shot } from "./test/e2e/support.mjs";

// This file is evaluated in the launcher and again in every worker, which inherits the replaced HOME: the user's real
// home is kept in the environment by the first evaluation.
env.HOARD_REAL_HOME ??= homedir();
const realHome = env.HOARD_REAL_HOME;

/** Downloaded Obsidian versions (about 650 MB), shared by every checkout and worktree. */
const cacheDir = env.OBSIDIAN_CACHE ?? path.join(realHome, ".obsidian-cache");
const repo = import.meta.dirname;
/** Per checkout and outside git, eslint and fallow. */
const work = path.join(repo, "node_modules", ".cache", "hoard-wdio");
const pluginDir = path.join(work, "plugin");
/** Keeps the fixture vault's name, which Obsidian shows. */
const vault = path.join(work, "vault", "hoard-test-vault");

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

// Once, in the launcher: the workers evaluate this file too and would write the same files at the same time. Here and
// not in onPrepare, whose errors wdio only logs: a run must not go on with what an earlier one staged.
if (!env.WDIO_WORKER_ID) {
    stagePlugin(path.join(repo, "dist"), pluginDir);
    stageVault(path.join(repo, "hoard-test-vault"), vault);
    // the app in front before the first Obsidian starts; a worker asking later could find another worker's Obsidian
    env.HOARD_FRONT_APP = frontApp() ?? "";
    // `--spec` narrows a group down to the named files and would drop root.mjs with it: a named spec runs on its own
    env.HOARD_ONE_INSTANCE = env.WDIO_ONE_INSTANCE === "1" && !process.argv.includes("--spec") ? "1" : "";
}
const oneInstance = env.HOARD_ONE_INSTANCE === "1";
const SPECS = "./test/e2e/specs/**/*.e2e.mjs";
/**
 * The specs that ask the live sources (Tenrai, Cinemeta, Wikidata…). Those rate-limit, so the container runs them in a
 * phase of their own, one Obsidian at a time: WDIO_PHASE=rest runs every other spec, WDIO_PHASE=api only these.
 * Without WDIO_PHASE every spec runs. A new spec that asks a source belongs on this list.
 */
const API_SPECS = ["addSearch", "addLink", "comicsAddSearch", "sourcesDetail", "sourcesSettings"].map((name) => `./test/e2e/specs/${name}.e2e.mjs`);
const phase = env.WDIO_PHASE;

const obsidianOptions = { appVersion: "latest", installerVersion: "latest", plugins: [pluginDir], vault };
/** A covered window must keep painting: animations and scroll events depend on frames. */
const KEEP_PAINTING = ["--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--disable-features=CalculateNativeWinOcclusion"];
let socketBefore = "none";

/** @type {WebdriverIO.Config} */
export const config = {
    runner: "local",
    framework: "mocha",
    // a nested list is one session: root.mjs first, so its hooks are in place for every spec
    specs: oneInstance ? [["./test/e2e/root.mjs", SPECS]] : phase === "api" ? API_SPECS : [SPECS],
    exclude: phase === "rest" ? API_SPECS : [],
    // the api phase asks the sources from one Obsidian at a time, desktop and phone included
    maxInstances: phase === "api" ? 1 : Number(env.WDIO_MAX_INSTANCES || 1),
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
    // the tests of a spec build on each other: after the first failure the rest would only fail for want of its state.
    // With one instance `bail` would end every spec after it too, so root.mjs skips the rest of the failed file instead.
    mochaOpts: { ui: "bdd", timeout: 120 * 1000, bail: !oneInstance },
    waitforInterval: 250,
    waitforTimeout: 10 * 1000,
    logLevel: "warn",
    cacheDir,
    injectGlobals: false,
    // wdio 10 rejects a selector with several matches; the steps mean "the first", as querySelector does
    strictSelectors: false,
    onPrepare: () => {
        socketBefore = socketId();
    },
    /**
     * Obsidian takes the focus when it starts. Its window stays where it is (a hidden one stops answering), but the app
     * that had the focus gets it back. WDIO_SHOW=1 leaves Obsidian in front.
     */
    before: () => {
        if (env.WDIO_SHOW !== "1") giveFocusBack(env.HOARD_FRONT_APP);
    },
    /** A failed test leaves a picture of where it stopped. */
    afterTest: async (test, _context, { passed }) => {
        if (!passed) await shot(test.parent, "failed").catch(() => {});
    },
    /** So does a failed `before` or `after` of a spec. */
    afterHook: async (test, _context, { passed }) => {
        if (!passed) await shot(test.parent, "failed").catch(() => {});
    },
    onComplete: () => {
        const after = socketId();
        if (after === socketBefore) return;
        throw new Error(
            `${CLI_SOCKET} changed during the run (${socketBefore} -> ${after}). If you did not start or quit your own Obsidian meanwhile, the sandbox took its CLI socket: restart Obsidian to get \`obsidian …\` back.`,
        );
    },
};
