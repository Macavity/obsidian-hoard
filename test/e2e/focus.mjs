// Which app has the focus (macOS). Obsidian takes it on every start; wdio.conf.mjs hands it back.
import { execFileSync } from "node:child_process";

const lsappinfo = (...args) => execFileSync("lsappinfo", args, { encoding: "utf8" }).trim();

/** Bundle path of the app in front, or null (not macOS, or nothing to tell). */
export function frontApp() {
    if (process.platform !== "darwin") return null;
    try {
        return /"(.*)"/.exec(lsappinfo("info", "-only", "bundlepath", lsappinfo("front")))?.[1] ?? null;
    } catch {
        return null;
    }
}

/** Brings the app at `bundlePath` back to the front unless it is there already. Never fails a run: it is a courtesy. */
export function giveFocusBack(bundlePath) {
    if (!bundlePath || frontApp() === bundlePath) return;
    try {
        execFileSync("open", ["-a", bundlePath]);
    } catch {
        // the app may have quit meanwhile
    }
}
