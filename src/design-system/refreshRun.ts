// A refresh the user asked for (a button in a detail view, a card menu): one run at a time per key, the busy state of
// its button, which survives a repaint while the request runs, and one notice per result. Knows no Type.

import { Notice } from "obsidian";

/** Keys of the runs going on. */
const running = new Set<string>();

/** True while the run of `key` goes on, so a repainted button shows it busy. */
export function isRunning(key: string): boolean {
    return running.has(key);
}

/** Marks a button busy: it spins and takes no clicks. */
export function setBusy(button: HTMLButtonElement, busy: boolean): void {
    button.toggleClass("is-loading", busy);
    button.disabled = busy;
}

/**
 * Runs `run` unless a run of `key` goes on (then answers `failed`), and shows `message` of the outcome when there is
 * one; a throw counts as `failed`.
 */
export async function runWithNotice<O>(key: string, run: () => Promise<O>, failed: O, message: (outcome: O) => string | null): Promise<O> {
    if (running.has(key)) return failed;
    running.add(key);
    let outcome: O;
    try {
        outcome = await run();
    } catch (e) {
        console.error("[Hoard] could not refresh the source data", e);
        outcome = failed;
    } finally {
        running.delete(key);
    }
    const text = message(outcome);
    if (text) new Notice(text);
    return outcome;
}
