import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { createFakeApp } from "../../../../test/helpers/fakeApp";
import { entryToProps } from "../domain/entryProps";
import { percentOf } from "../../../shared/domain/progress";
import { countingEpisodes, watchedEpisodes, watchProgress } from "../domain/progress";
import { VaultLayout } from "../../../shared/storage/VaultLayout";
import { WatchlistReader } from "./WatchlistReader";

// vitest runs from the repo root, like the other tests that read repo files
const VAULT = "hoard-test-vault";
const TODAY = "2026-11-24";
const INVALID_YAML = "Movie/Broken Properties";

/** Every versioned note of the test vault, keyed by its vault path; Obsidian's own folder is left out. */
function vaultFiles(): Record<string, string> {
    const files: Record<string, string> = {};
    for (const rel of readdirSync(VAULT, { recursive: true, encoding: "utf8" })) {
        const path = rel.split(sep).join("/");
        if (path.startsWith(".obsidian") || !path.endsWith(".md")) continue;
        files[path] = readFileSync(join(VAULT, rel), "utf8");
    }
    return files;
}

const noteIds = (files: Record<string, string>): string[] =>
    Object.keys(files)
        .filter((p) => /^Hoard\/(Movie|Series|Anime)\/[^/]+\.md$/.test(p))
        .map((p) => relative("Hoard", p).replace(/\.md$/, ""));

const frontmatter = (content: string): unknown => parse(/^---\n([\s\S]*?)\n---/.exec(content)?.[1] ?? "");

describe("test vault notes", () => {
    const files = vaultFiles();
    let reader: WatchlistReader;

    beforeAll(() => {
        const { app } = createFakeApp(files);
        reader = new WatchlistReader(app.vault, app.metadataCache, () => new VaultLayout("Hoard"));
        reader.start();
    });

    const entry = (id: string) => {
        const e = reader.get(id);
        if (!e) throw new Error(`no entry for ${id}`);
        return e;
    };

    it("gives an entry for every note in a type folder except the one with invalid YAML", () => {
        const expected = noteIds(files).filter((id) => id !== INVALID_YAML).sort();
        expect(expected.length).toBeGreaterThanOrEqual(8);
        expect(reader.list().map((e) => e.id).sort()).toEqual(expected);
        expect(reader.get(INVALID_YAML)).toBeUndefined();
    });

    it("holds the full property set, as the plugin writes it, in every complete note", () => {
        for (const id of ["Movie/Heat", "Movie/Unseen", "Series/Severance", "Series/Two Seasons", "Series/Almost Done", "Anime/Frieren"]) {
            const props = frontmatter(files[`Hoard/${id}.md`] ?? "");
            expect(props, id).toEqual(entryToProps(entry(id)));
            expect(Object.keys(props as object), id).toEqual(Object.keys(entryToProps(entry(id))));
        }
    });

    it("reads a minimal note with defaults", () => {
        expect(entry("Series/Minimal Entry")).toMatchObject({
            name: "Minimal Entry", status: "Plan to watch", priority: "", rating: 0, runtime: 0,
            dateStarted: "", dateFinished: "", releaseDate: "", seasons: [],
        });
    });

    it("costs an unreadable value only its own field", () => {
        expect(entry("Movie/Unreadable Value")).toMatchObject({ rating: 0, status: "Watching", runtime: 45 });
    });

    it("leaves skipped episodes and an unreleased season out of the count", () => {
        const e = entry("Series/Two Seasons");
        expect(e.seasons).toHaveLength(2);
        expect([countingEpisodes(e, TODAY), watchedEpisodes(e, TODAY), percentOf(watchProgress(e, TODAY))]).toEqual([8, 6, 75]);
    });

    it("has one episode left in Almost Done and none seen in Unseen", () => {
        const almost = entry("Series/Almost Done");
        expect(countingEpisodes(almost, TODAY) - watchedEpisodes(almost, TODAY)).toBe(1);
        expect(entry("Movie/Unseen")).toMatchObject({ status: "Plan to watch", rating: 0, dateStarted: "" });
        expect(percentOf(watchProgress(entry("Movie/Unseen"), TODAY))).toBe(0);
    });
});
