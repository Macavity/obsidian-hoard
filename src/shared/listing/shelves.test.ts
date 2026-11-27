import { describe, expect, it } from "vitest";
import { fakeEntry, type FakeEntry } from "../../../test/helpers/fakeEntry";
import { buildShelves, byCategory, byStatus, commonStrips, type ShelfSpec } from "./shelves";

const today = "2026-11-26";

/** A list with its own strip of recent use and status order, one grouping and no By type. */
const SPEC: ShelfSpec<FakeEntry> = {
    registry: { ids: ["recentlyUsed", "recentlyReleased", "byStatus", "byCategory"], defaultOff: [], exclusive: [["byStatus", "byCategory"]] },
    strips: commonStrips<FakeEntry>("recentlyUsed", (e) => e.url, "Soon"),
    groupings: { byStatus: byStatus(["Open", "Done"]), byCategory: byCategory() },
};
const ids = (list: readonly { id: string }[]) => list.map((e) => e.id);

describe("commonStrips", () => {
    it("names the strip of recent use as the owner asks and fills it from the owner's stamp, else Date Finished", () => {
        const all = [fakeEntry({ id: "a", url: "2026-11-20T00:00:00Z" }), fakeEntry({ id: "b", dateFinished: "2026-11-25" }), fakeEntry({ id: "c" })];
        expect(Object.keys(SPEC.strips)).toEqual(["favorites", "recentlyAdded", "recentlyUsed", "recentlyReleased"]);
        expect(ids(SPEC.strips.recentlyUsed!(all, today))).toEqual(["b", "a"]);
    });
    it("keeps entries in the owner's upcoming status off Recently released", () => {
        const all = [fakeEntry({ id: "r", releaseDate: "2026-11-01" }), fakeEntry({ id: "s", status: "Soon", releaseDate: "2026-11-01" })];
        expect(ids(SPEC.strips.recentlyReleased!(all, today))).toEqual(["r"]);
    });
});

describe("groupings", () => {
    it("groups by the owner's status order, unknown ones after it", () => {
        const all = ["Zed", "Done", "Open"].map((status) => fakeEntry({ id: status, status }));
        expect(SPEC.groupings.byStatus!(all).map((b) => [b.key, ids(b.entries)])).toEqual([
            ["Open", ["Open"]],
            ["Done", ["Done"]],
            ["Zed", ["Zed"]],
        ]);
    });
    it("groups by category ignoring case, the entries without one last", () => {
        const all = [fakeEntry({ id: "a", category: ["Noir"] }), fakeEntry({ id: "b", category: ["noir"] }), fakeEntry({ id: "c" })];
        expect(SPEC.groupings.byCategory!(all).map((b) => [b.key, ids(b.entries)])).toEqual([
            ["Noir", ["a", "b"]],
            ["", ["c"]],
        ]);
    });
});

describe("buildShelves", () => {
    const all = [fakeEntry({ id: "b", status: "Done" }), fakeEntry({ id: "a", status: "Open" })];
    const visible = new Set(ids(all));
    const byId = (x: FakeEntry, y: FakeEntry) => x.id.localeCompare(y.id);

    it("takes the grouping ids from the spec, ignoring shelves it does not know", () => {
        const layout = [{ id: "unknown", enabled: true }, { id: "byCategory", enabled: false }, { id: "byStatus", enabled: true }];
        const sections = buildShelves(SPEC, all, visible, layout, byId, today, false);
        expect(sections.map((s) => s.id)).toEqual(["byStatus"]);
    });
    it("puts the flat grid where the first grouping stands when none is on", () => {
        const layout = [{ id: "byCategory", enabled: false }, { id: "recentlyUsed", enabled: true }];
        const sections = buildShelves(SPEC, all, visible, layout, byId, today, false);
        expect(sections).toEqual([
            { id: "allTitles", kind: "grid", entries: [all[1], all[0]], headed: true },
            { id: "recentlyUsed", kind: "strip", entries: [] },
        ]);
    });
});
