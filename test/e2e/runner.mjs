// Step runner for the smoke test: runs steps in order, each once on desktop and once at phone width, collects failures
// instead of aborting, cleans up after each run.
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { evalJs, LOADED, obs, screenshot, waitFor } from "../../scripts/lib/cli.mjs";
import { failWithScreenshot } from "./failure.mjs";

const VARIANTS = ["desktop", "phone"];
const PHONE = { width: 360, height: 800, deviceScaleFactor: 2, mobile: true };
const IS_PHONE = "String(document.body.classList.contains('is-phone'))";

const cdp = (method, params) => obs("dev:cdp", { method, params: JSON.stringify(params) });

export function parseArgs(argv) {
    const i = argv.indexOf("--only");
    const only = i >= 0 ? argv[i + 1] : null;
    if (only === undefined || only?.startsWith("--")) throw new Error("--only needs a step name");
    return { only };
}

/**
 * `dev:mobile` reloads the app. The page it replaces still answers for a moment, and while the new one loads every CLI
 * command answers "Command … not found": wait for the page in the wanted mode with the plugin loaded.
 */
async function untilReady(mobile, withPlugin = true) {
    const ready = withPlugin ? LOADED : "String(app.workspace.layoutReady)";
    try {
        return await waitFor(() => {
            try {
                return evalJs(`String(app.isMobile === ${mobile} && ${ready} === 'true')`) === "true";
            } catch {
                return false;
            }
        }, 30000, 500);
    } catch (e) {
        throw new Error(`${mobile ? "phone" : "desktop"} mode not ready (${appState()}): ${e.message}`);
    }
}

/** What the app reports while it should be ready, for the timeout message. */
function appState() {
    try {
        return evalJs("JSON.stringify({ isMobile: app.isMobile, layoutReady: app.workspace.layoutReady, hoard: !!app.plugins.plugins['hoard'], visibility: document.visibilityState })");
    } catch (e) {
        return `no answer: ${e.message}`;
    }
}

/**
 * Switches to mobile emulation at phone width. Obsidian picks is-phone or is-tablet while it loads, so the viewport is set
 * before `dev:mobile on` reloads the app. The override survives reloads; leavePhone() clears it.
 */
async function enterPhone() {
    cdp("Emulation.setDeviceMetricsOverride", PHONE);
    obs("dev:mobile", { on: true });
    await untilReady(true);
    await waitFor(() => evalJs(IS_PHONE) === "true", 10000, 250);
}

/** Back to desktop (layout ready is enough: a plugin that does not load must not read as "no desktop"): each part is tried even if an earlier one failed; problems are returned, never thrown. */
async function leavePhone() {
    const problems = [];
    try {
        cdp("Emulation.clearDeviceMetricsOverride", {});
    } catch (e) {
        problems.push(`clearing the phone viewport failed: ${e.message}`);
    }
    try {
        obs("dev:mobile", { off: true });
    } catch (e) {
        problems.push(`dev:mobile off failed: ${e.message}`);
    }
    try {
        await untilReady(false, false);
    } catch (e) {
        problems.push(`Obsidian did not return to desktop mode: ${e.message}`);
    }
    return problems;
}

export async function runSteps(steps, opts) {
    // An aborted earlier run may have left Obsidian in phone mode; the desktop variant would then pass for the wrong reason.
    const failures = [];
    if (evalJs("String(app.isMobile)") === "true") failures.push(...(await leavePhone()).map((p) => `left in phone mode by an earlier run: ${p}`));
    const selected = opts.only === null ? steps : steps.filter((s) => s.name === opts.only);
    if (opts.only !== null && selected.length === 0) return [`smoke: unknown step ${opts.only}`];
    const out = opts.out ?? process.env.SMOKE_OUT ?? join(tmpdir(), "hoard-smoke");
    mkdirSync(out, { recursive: true });
    for (const step of selected) {
        const dir = join(out, step.name);
        mkdirSync(dir, { recursive: true });
        for (const variant of VARIANTS) {
            const label = `${step.name} (${variant})`;
            const ctx = {
                out,
                variant,
                fail: (msg) => failures.push(`${label}: ${msg}`),
                shot: (name) => screenshot(join(dir, `${name}--${variant}.png`)),
            };
            try {
                if (variant === "phone") await enterPhone();
                else if (evalJs("String(app.isMobile)") !== "false") throw new Error("desktop variant runs in mobile mode");
                await step.run(ctx);
            } catch (e) {
                failWithScreenshot({ ...ctx, fail: (msg) => failures.push(msg) }, label, e, `${step.name}/failed--${variant}`);
            } finally {
                try {
                    await opts.cleanup();
                } catch (e) {
                    failures.push(`${label}: cleanup failed: ${e instanceof Error ? e.message : String(e)}`);
                }
                if (variant === "phone") failures.push(...(await leavePhone()).map((p) => `${label}: ${p}`));
            }
        }
    }
    return failures;
}
