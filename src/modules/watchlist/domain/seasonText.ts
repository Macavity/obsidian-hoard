import { joinRuns, numbersBetween, sortedUnique } from "../../../shared/domain/episodeRange";
import type { Season } from "./model";
import { fillWatched, isReleased } from "./progress";

/** One line of the seasons text in the edit form, as read. */
export interface SeasonLine {
    name: string;
    episodes: number;
    skipped: number[];
    releaseDate: string;
}

/** `Name: N`, optionally ` (skip list)`, optionally ` [YYYY-MM-DD]`. */
const LINE = /^(.+?):\s*(\d+)(?:\s*\(([^)]+)\))?(?:\s*\[(\d{4}-\d{2}-\d{2})\])?/;

/** Numbers of one skip entry: `n`, or `a-b` with exactly one dash; anything else names none. */
function skipEntry(entry: string): number[] {
    const [from, to, ...more] = entry.split("-").map((n) => parseInt(n, 10));
    if (from === undefined || more.length > 0) return [];
    const end = to ?? from;
    return Number.isNaN(from) || Number.isNaN(end) ? [] : numbersBetween(from, end);
}

/** A skip list such as `5,8,33-37`, leniently: an unreadable entry is dropped, the others count. */
function skipList(text: string): number[] {
    return sortedUnique(text.split(",").map((e) => e.trim()).filter(Boolean).flatMap(skipEntry));
}

function parseLine(line: string): SeasonLine | undefined {
    const m = LINE.exec(line.trim());
    const name = m?.[1]?.trim();
    if (!m?.[2] || !name) return undefined;
    return { name, episodes: Number(m[2]), skipped: m[3] ? skipList(m[3]) : [], releaseDate: m[4] ?? "" };
}

/** The seasons text, one season per line; lines of another form are ignored. Counts are not checked. */
export function parseSeasonLines(text: string): SeasonLine[] {
    return text.split(/\r?\n/).flatMap((line) => parseLine(line) ?? []);
}

function formatLine(s: Season): string {
    const skipped = s.skipped.length > 0 ? ` (${joinRuns(s.skipped, ",")})` : "";
    const date = s.releaseDate ? ` [${s.releaseDate}]` : "";
    return `${s.name}: ${s.episodes}${skipped}${date}`;
}

/** The inverse of parseSeasonLines: one line per season, skip list as `5,8,33-37`. */
export function formatSeasonLines(seasons: readonly Season[]): string {
    return seasons.map(formatLine).join("\n");
}

const episodeSum = (seasons: readonly { episodes: number }[]): number => seasons.reduce((n, s) => n + s.episodes, 0);

const nameKey = (name: string): string => name.trim().toLowerCase();

/**
 * The MAL ID a line keeps, which the text does not show: that of the season with its name, else that of the season
 * at its position when that one was only renamed (its name is gone from the text); else none, and a refresh fills it.
 */
function malIdOf(prev: readonly Season[], next: readonly SeasonLine[], i: number): number {
    const named = prev.find((s) => nameKey(s.name) === nameKey(next[i]!.name));
    if (named) return named.malId;
    const inPlace = prev[i];
    return inPlace && !next.some((line) => nameKey(line.name) === nameKey(inPlace.name)) ? inPlace.malId : 0;
}

/**
 * The seasons after saving an edited seasons text. Each season keeps the progress of the season at the same
 * position; name, count, skip list and date come from the text; the MAL ID follows the name (`malIdOf`). A
 * completed entry whose episode count changed (and stays above 0) ends with every episode of its released seasons
 * ticked.
 */
export function applySeasonEdit(prev: readonly Season[], next: readonly SeasonLine[], completed: boolean, today: string): Season[] {
    const seasons = next.map((line, i): Season => ({ ...line, watched: prev[i]?.watched ?? [], malId: malIdOf(prev, next, i) }));
    const total = episodeSum(next);
    if (!completed || total === 0 || total === episodeSum(prev)) return seasons;
    return seasons.map((s) => (isReleased(s, today) ? fillWatched(s) : s));
}
