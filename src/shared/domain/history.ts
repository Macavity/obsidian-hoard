import { formatRange, MAX_EPISODE, numbersBetween, parseRange, sortedUnique } from "./episodeRange";

/** The frontmatter property holding an entry's history lines. */
export const HISTORY_PROP = "History";

/** What a history line records. */
export type HistoryAction = "watched" | "read" | "status" | "rating";

/** One line, parsed. `at` = local "YYYY-MM-DD HH:mm"; `detail` as written in the note. */
export interface HistoryEvent {
    at: string;
    action: HistoryAction;
    detail: string;
}

/** Progress as groups: numbered (`S1`, `Ch` → numbers) and named (volume names). */
export interface ProgressDetail {
    counts: Readonly<Record<string, readonly number[]>>;
    names: readonly string[];
}

/** What one write records, before it is merged into today's lines. */
export type HistoryChange =
    | { action: "watched" | "read"; added: ProgressDetail; removed: ProgressDetail }
    | { action: "status"; from: string; to: string }
    | { action: "rating"; value: number };

const SEPARATOR = " · ";
const GROUP_SEPARATOR = "; ";
const STATUS_ARROW = " → ";
const ACTIONS: readonly HistoryAction[] = ["watched", "read", "status", "rating"];
const LINE = /^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}) · ([a-z]+) · (.*)$/;
const GROUP = /^([^:]+): (.+)$/;
const NAME_SEPARATORS = /\s*;\s*|\s+·\s+/g;

const pad = (n: number): string => String(n).padStart(2, "0");

/** `now` as "YYYY-MM-DD HH:mm" in local time. */
export function localStamp(now: Date): string {
    const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    return `${date} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

/** True when `at` names a real calendar minute (no Feb 30, no 24:00). */
function isValidStamp(at: string): boolean {
    const [y, mo, d, h, mi] = at.split(/[- :]/).map(Number) as [number, number, number, number, number];
    const utc = new Date(Date.UTC(y, mo - 1, d, h, mi));
    return utc.toISOString().slice(0, 16).replace("T", " ") === at;
}

function isAction(action: string): action is HistoryAction {
    return ACTIONS.includes(action as HistoryAction);
}

/** One note line as an event, or undefined when it is foreign (unknown action, invalid time, empty detail). */
export function parseHistoryLine(line: string): HistoryEvent | undefined {
    const m = LINE.exec(line);
    if (!m) return undefined;
    const [, at = "", action = "", detail = ""] = m;
    if (!isAction(action) || !isValidStamp(at) || detail.trim() === "") return undefined;
    return { at, action, detail };
}

/** An event as its note line: `<at> · <action> · <detail>`. */
export function formatHistoryLine(e: HistoryEvent): string {
    return [e.at, e.action, e.detail].join(SEPARATOR);
}

/** A progress detail such as `S1: 3-5; Vol. 2` as groups, or undefined when it holds no group. */
export function parseProgress(detail: string): ProgressDetail | undefined {
    const counts: Record<string, number[]> = {};
    const names: string[] = [];
    for (const group of detail.split(";").map((g) => g.trim()).filter(Boolean)) {
        const m = GROUP.exec(group);
        const nums = m?.[1] && m[2] ? parseRange(m[2]) : undefined;
        if (m?.[1] && nums) counts[m[1]] = sortedUnique([...(counts[m[1]] ?? []), ...nums]);
        else if (!names.includes(group)) names.push(group);
    }
    const progress = { counts, names };
    return isEmptyProgress(progress) ? undefined : progress;
}

const cleanName = (name: string): string => name.replace(NAME_SEPARATORS, " ").trim();

/** Groups as one detail: numbered groups first (natural label order), then names; separators in names become spaces. */
export function formatProgress(p: ProgressDetail): string {
    const numbered = Object.keys(p.counts)
        .filter((label) => (p.counts[label] ?? []).length > 0)
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
        .map((label) => `${label}: ${formatRange(p.counts[label] ?? [])}`);
    const names = p.names.map(cleanName).filter(Boolean);
    return [...numbered, ...names].join(GROUP_SEPARATOR);
}

/** The numbers between two read counters as `read` under `group`, cut at the maximum: `added` on a rise, `removed` on a fall. */
export function counterChange(group: string, before: number, after: number): HistoryChange | undefined {
    const counted = (nums: number[]): ProgressDetail => ({ counts: nums.length > 0 ? { [group]: nums } : {}, names: [] });
    const rose = numbersBetween(before + 1, Math.min(after, MAX_EPISODE));
    const fell = numbersBetween(after + 1, Math.min(before, MAX_EPISODE));
    if (rose.length === 0 && fell.length === 0) return undefined;
    return { action: "read", added: counted(rose), removed: counted(fell) };
}

/** What an edit changed that the history records: the owner's `read` change, then status and rating. */
export function entryChanges(before: { status: string; rating: number }, after: { status: string; rating: number }, read: HistoryChange | undefined): HistoryChange[] {
    const changes: HistoryChange[] = read ? [read] : [];
    if (before.status !== after.status) changes.push({ action: "status", from: before.status, to: after.status });
    if (before.rating !== after.rating) changes.push({ action: "rating", value: after.rating });
    return changes;
}

/** The parsed lines of a raw property value: tolerant, foreign lines and exact duplicates dropped, note order kept. */
export function readHistory(raw: unknown): HistoryEvent[] {
    if (!Array.isArray(raw)) return [];
    const lines = new Set(raw.filter((l): l is string => typeof l === "string"));
    return [...lines].map(parseHistoryLine).filter((e): e is HistoryEvent => e !== undefined);
}

/** The mergeable content of one action's line(s). */
type State =
    | { kind: "progress"; progress: ProgressDetail }
    | { kind: "status"; from: string; to: string }
    | { kind: "rating"; value: number };

function isEmptyProgress(p: ProgressDetail): boolean {
    return p.names.length === 0 && Object.values(p.counts).every((nums) => nums.length === 0);
}

function unionProgress(a: ProgressDetail, b: ProgressDetail): ProgressDetail {
    const counts: Record<string, number[]> = {};
    for (const [label, nums] of [...Object.entries(a.counts), ...Object.entries(b.counts)]) {
        counts[label] = sortedUnique([...(counts[label] ?? []), ...nums]);
    }
    return { counts, names: [...new Set([...a.names, ...b.names])] };
}

function subtractProgress(a: ProgressDetail, b: ProgressDetail): ProgressDetail {
    const counts: Record<string, number[]> = {};
    for (const [label, nums] of Object.entries(a.counts)) {
        const gone = new Set(b.counts[label] ?? []);
        counts[label] = nums.filter((n) => !gone.has(n));
    }
    const gone = new Set(b.names.map(cleanName));
    return { counts, names: a.names.filter((name) => !gone.has(cleanName(name))) };
}

/** The state a line's detail holds for its action, or undefined when the detail does not fit the action. */
function stateOf(e: HistoryEvent): State | undefined {
    if (e.action === "status") {
        const [from, to, ...rest] = e.detail.split(STATUS_ARROW);
        return from !== undefined && to !== undefined && rest.length === 0 ? { kind: "status", from, to } : undefined;
    }
    if (e.action === "rating") {
        const value = Number(e.detail);
        return e.detail.trim() !== "" && Number.isFinite(value) ? { kind: "rating", value } : undefined;
    }
    const progress = parseProgress(e.detail);
    return progress ? { kind: "progress", progress } : undefined;
}

/** `later` merged onto `earlier`: progress unites, status keeps the first from and the last to, rating takes the last. */
function combine(earlier: State | undefined, later: State): State {
    if (earlier?.kind === "progress" && later.kind === "progress") {
        return { kind: "progress", progress: unionProgress(earlier.progress, later.progress) };
    }
    if (earlier?.kind === "status" && later.kind === "status") return { kind: "status", from: earlier.from, to: later.to };
    return later;
}

/** `p` as a line would read it back, so a name such as `Part: 2` meets the count group it becomes in the note. */
const asWritten = (p: ProgressDetail): ProgressDetail => parseProgress(formatProgress(p)) ?? p;

function applyChange(state: State | undefined, change: HistoryChange): State {
    if (change.action === "status") return combine(state, { kind: "status", from: change.from, to: change.to });
    if (change.action === "rating") return { kind: "rating", value: change.value };
    const added = combine(state, { kind: "progress", progress: asWritten(change.added) });
    const progress = added.kind === "progress" ? added.progress : asWritten(change.added);
    return { kind: "progress", progress: subtractProgress(progress, asWritten(change.removed)) };
}

/** The detail text of a state, or undefined when nothing is left to record. */
function detailOf(state: State): string | undefined {
    if (state.kind === "status") return state.from === state.to ? undefined : `${state.from}${STATUS_ARROW}${state.to}`;
    if (state.kind === "rating") return String(state.value);
    return isEmptyProgress(state.progress) ? undefined : formatProgress(state.progress);
}

/** A line of `lines` that belongs to a day and action group. */
interface Member {
    index: number;
    event: HistoryEvent;
    state: State;
}

/** The lines of `day` with `action` whose detail fits the action, in note order. */
function membersOf(lines: readonly unknown[], day: string, action: HistoryAction): Member[] {
    const out: Member[] = [];
    lines.forEach((line, index) => {
        const event = typeof line === "string" ? parseHistoryLine(line) : undefined;
        if (!event || event.action !== action || !event.at.startsWith(day)) return;
        const state = stateOf(event);
        if (state) out.push({ index, event, state });
    });
    return out;
}

/** The members' states merged in time order (a synced line may stand after a later one in the note). */
function mergedState(members: readonly Member[]): State | undefined {
    const byTime = [...members].sort((a, b) => a.event.at.localeCompare(b.event.at));
    return byTime.reduce<State | undefined>((acc, m) => combine(acc, m.state), undefined);
}

/** Replaces `members` by one line at the first member's position (or appends it), dropped when `state` is empty. */
function collapse(lines: unknown[], members: readonly Member[], action: HistoryAction, state: State, at: string): void {
    const detail = detailOf(state);
    const line = detail === undefined ? undefined : formatHistoryLine({ at, action, detail });
    const [first, ...rest] = members;
    for (const m of [...rest].reverse()) lines.splice(m.index, 1);
    if (first && line !== undefined) lines[first.index] = line;
    else if (first) lines.splice(first.index, 1);
    else if (line !== undefined) lines.push(line);
}

/**
 * `lines` with `changes` recorded: each change merges into today's line(s) of its action (local day of `now`),
 * stamped with `now`; without such a line it is appended. Earlier days and foreign elements stay untouched.
 */
export function applyHistory(lines: readonly unknown[], changes: readonly HistoryChange[], now: Date): unknown[] {
    const out = [...lines];
    const at = localStamp(now);
    const day = at.slice(0, 10);
    for (const change of changes) {
        const members = membersOf(out, day, change.action);
        collapse(out, members, change.action, applyChange(mergedState(members), change), at);
    }
    return out;
}

/** Removes the first element of `lines` equal to `line`. */
function removeFirst(lines: unknown[], line: unknown): void {
    const index = lines.indexOf(line);
    if (index >= 0) lines.splice(index, 1);
}

/** Elements of `a` not matched by an equal element of `b`, counting duplicates. */
function without(a: readonly unknown[], b: readonly unknown[]): unknown[] {
    const rest = [...b];
    return a.filter((x) => {
        const index = rest.indexOf(x);
        if (index < 0) return true;
        rest.splice(index, 1);
        return false;
    });
}

/** The note's value as a list: a single value that is no list stays as its first element, an empty one is none. */
function asList(value: unknown): unknown[] {
    if (Array.isArray(value)) return [...(value as unknown[])];
    return value === undefined || value === null || value === "" ? [] : [value];
}

/**
 * The edit `base` → `next` replayed onto the note's `current` value, so lines another device synced in stay.
 * Removed lines are taken out, added lines appended, then each day that got a line has its lines merged per action
 * (at the first line's position, stamped with the latest time). Undefined when no line is left, so the property goes.
 */
export function rebaseHistory(current: unknown, base: readonly unknown[], next: readonly unknown[]): unknown[] | undefined {
    const out = asList(current);
    for (const line of without(base, next)) removeFirst(out, line);
    const added = without(next, base);
    out.push(...added);
    const days = new Set(readHistory(added).map((e) => e.at.slice(0, 10)));
    for (const day of days) {
        for (const action of ACTIONS) {
            const members = membersOf(out, day, action);
            if (members.length < 2) continue;
            const state = mergedState(members);
            const at = members.map((m) => m.event.at).sort().at(-1) ?? day;
            if (state) collapse(out, members, action, state, at);
        }
    }
    return out.length > 0 ? out : undefined;
}
