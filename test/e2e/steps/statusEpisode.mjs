// Step "statusEpisode": the detail view of a series ticks the next episode (Season 2, episode 4) and changes the status
// through the pill. The note on disk then differs in exactly `Seasons` (Season 2 watched "1-4", Season 1 untouched),
// `Progress`, `Status`, `Date Modified` and `Last Watched` (the tick stamps it); the body stays. The note is written back at the end, so the phone variant
// starts from the same state.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { assert, evalJs, VAULT_PATH, waitFor } from "../../../scripts/lib/cli.mjs";
import { scrollToCard } from "../entries.mjs";
import { click, closeModals, waitForSelector } from "../ui.mjs";

const ID = "Series/Severance";
const FILE = join(VAULT_PATH, "Hoard", `${ID}.md`);
const VIEW = "hoard-view";
const COMMAND = "hoard:open-panel";
const DETAIL = ".modal .hoard-detail";
const NEXT_EPISODE = `${DETAIL} .hoard-episodes__cell:not(.is-watched)`;
const STATUS = `${DETAIL} .hoard-detail__status`;
const PICK = "[data-hoard-smoke='menu-pick']";
/** The status label in English and German. */
const DROPPED = ["Dropped", "Abgebrochen"];
const EXPECTED_CHANGES = ["Date Modified", "Last Watched", "Progress", "Seasons", "Status"];

/** waitFor with the awaited state in its error. */
async function until(what, fn, timeoutMs = 10000) {
    try {
        return await waitFor(fn, timeoutMs, 250);
    } catch (e) {
        throw new Error(`${what}: ${e.message}`);
    }
}

/** Properties as raw `key: value` text (nested lines kept) and the body after the closing `---`. */
function readNote() {
    const text = readFileSync(FILE, "utf8");
    const end = text.indexOf("\n---\n", 4);
    const props = new Map();
    let key = null;
    for (const line of text.slice(4, end).split("\n")) {
        const m = /^([^\s:][^:]*):(.*)$/.exec(line);
        if (m) {
            key = m[1];
            props.set(key, m[2].trim());
        } else if (key) props.set(key, `${props.get(key)}\n${line}`);
    }
    return { text, props, body: text.slice(end + 5) };
}

const changedKeys = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k)).sort();

/** The `Watched` range text of each season in the nested `Seasons` list, quotes stripped. */
function watchedPerSeason(seasons) {
    return (seasons ?? "")
        .split(/\n\s*- /)
        .slice(1)
        .map((block) => /Watched:\s*"?([^"\n]*)"?/.exec(block)?.[1]?.trim() ?? "");
}

/** Marks the menu item whose text is one of `labels`, so a selector can reach it. */
function markMenuItem(labels) {
    return evalJs(`(() => {
    const items = [...document.querySelectorAll('.menu .menu-item')];
    const item = items.find((el) => ${JSON.stringify(labels)}.includes(el.textContent.trim()));
    if (!item) return 'false';
    item.setAttribute('data-hoard-smoke', 'menu-pick');
    return 'true';
})()`) === "true";
}

/** The phone's menu sheet goes on the next animation frame, which a covered window never runs: removed here then. */
async function waitMenuGone() {
    const left = () => Number(evalJs("String(document.querySelectorAll('.menu, .suggestion-bg').length)"));
    try {
        await waitFor(() => left() === 0, 2000, 250);
    } catch {
        assert(evalJs("document.visibilityState") === "hidden", "the menu stayed open after the pick in a visible window");
        evalJs("(document.querySelectorAll('.menu, .suggestion-bg').forEach((el) => el.remove()), 'ok')");
    }
}

const cachedStatus = () => evalJs(`String(app.metadataCache.getCache('Hoard/${ID}.md')?.frontmatter?.Status)`);

async function openDetail() {
    await waitFor(() => evalJs(`String(!!app.commands.commands['${COMMAND}'])`) === "true", 30000, 250);
    evalJs(`(app.workspace.detachLeavesOfType('${VIEW}'), 'ok')`);
    evalJs(`String(app.commands.executeCommandById('${COMMAND}'))`);
    await click(await scrollToCard(ID));
    await waitForSelector(`${DETAIL} .hoard-episodes__cell`);
}

async function edit(before, ctx) {
    await click(NEXT_EPISODE);
    const cell = evalJs(`document.querySelectorAll(${JSON.stringify(`${DETAIL} .hoard-episodes__season:nth-child(2) .hoard-episodes__cell`)})[3]?.textContent ?? ''`);
    assert(cell === "✓", `episode 4 of Season 2 shows ✓, not ${JSON.stringify(cell)}`);
    ctx.shot("episode");
    await until("Season 2 watched 1-4 on disk", () => watchedPerSeason(readNote().props.get("Seasons"))[1] === "1-4");

    await click(STATUS);
    await until("status menu", () => markMenuItem(DROPPED));
    await click(PICK);
    await until("Status: Dropped on disk", () => readNote().props.get("Status") === "Dropped");
    await waitMenuGone();
    ctx.shot("status");

    const after = readNote();
    const changed = changedKeys(before.props, after.props);
    assert(JSON.stringify(changed) === JSON.stringify(EXPECTED_CHANGES), `changed properties: ${changed.join(", ")}`);
    const watched = watchedPerSeason(after.props.get("Seasons"));
    assert(JSON.stringify(watched) === JSON.stringify(["1-9", "1-4"]), `watched per season: ${watched.join(" | ")}`);
    assert(after.props.get("Progress") === "68", `Progress: ${after.props.get("Progress")}`);
    assert(after.body === before.body, "body changed");
}

async function run(ctx) {
    const before = readNote();
    assert(before.props.get("Status") === "Watching", `${ID} starts as Watching`);
    assert(JSON.stringify(watchedPerSeason(before.props.get("Seasons"))) === JSON.stringify(["1-9", "1-3"]), `${ID} starts with 1-9 and 1-3 watched`);
    try {
        await openDetail();
        ctx.shot("open");
        await edit(before, ctx);
    } finally {
        // closing first: the view writes what it still holds before the note is put back
        await closeModals();
        evalJs(`(app.workspace.detachLeavesOfType('${VIEW}'), 'ok')`);
        // back to the committed note; Obsidian must have read it before the next variant starts
        if (readFileSync(FILE, "utf8") !== before.text) {
            writeFileSync(FILE, before.text);
            await waitFor(() => cachedStatus() === "Watching", 15000, 250);
        }
    }
}

export const statusEpisodeStep = { name: "statusEpisode", run };
