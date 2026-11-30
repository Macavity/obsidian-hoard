import type { App } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import { showGapsResult } from "../notices";
import type { EntryGap } from "../../shared/domain/gaps";
import { debouncedChanges, detailGaps, gapsModalSpec, type GapsTexts, gapsTexts, listGaps, type OwnerGaps, ownerGaps } from "./gapsSpec";

vi.mock("../notices", () => ({ showGapsResult: vi.fn() }));

const texts: GapsTexts = {
    icons: { fillable: (n) => `fillable ${n}`, elsewhere: (n) => `elsewhere ${n}` },
    tabIcons: { fillable: (n) => `tab fillable ${n}`, elsewhere: (n) => `tab elsewhere ${n}` },
    modal: { title: "Missing", fillableHeading: "F", elsewhereHeading: "E", fill: (n) => `Fill ${n}`, openSettings: "Settings", empty: "None" },
    kind: (gap) => `kind:${gap}`,
    reason: (reason) => `reason:${reason.kind}`,
};

const gaps: EntryGap[] = [
    { id: "a", gap: "totals", category: "fillable", reason: { kind: "never" } },
    { id: "b", gap: "cover", category: "elsewhere", reason: { kind: "key", source: "tmdb" } },
    { id: "b", gap: "totals", category: "elsewhere", reason: { kind: "manual" } },
];

const calls = { fill: vi.fn(), openEntry: vi.fn(), openSettings: vi.fn() };

function owner(over: Partial<OwnerGaps> = {}): OwnerGaps {
    return {
        gaps: () => gaps,
        titleOf: (id) => `Title ${id}`,
        onChange: () => () => undefined,
        fill: calls.fill,
        openEntry: (id) => void calls.openEntry(id),
        openSettings: () => void calls.openSettings(),
        ...over,
    };
}

afterEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
    document.body.empty();
});

describe("gapsTexts", () => {
    it("names each owner's totals, and the source a reason points to", () => {
        expect((["seasons", "chapters", "pages"] as const).map((u) => gapsTexts(u).kind("totals"))).toEqual(["Seasons", "Chapters and volumes", "Page total"]);
        expect(gapsTexts("pages").reason({ kind: "id", source: "openlibrary" })).toBe("Add the Open Library id to the note");
        expect(gapsTexts("pages").reason({ kind: "retry" })).toBe("The last fetch failed, try again");
    });
});

describe("gapsModalSpec", () => {
    it("maps every gap to a row with its texts, category and settings hint", () => {
        const rows = gapsModalSpec(owner(), texts).rows();
        expect(rows).toEqual([
            { id: "a", title: "Title a", kind: "kind:totals", reason: "reason:never", category: "fillable", settingsHint: false },
            { id: "b", title: "Title b", kind: "kind:cover", reason: "reason:key", category: "elsewhere", settingsHint: true },
            { id: "b", title: "Title b", kind: "kind:totals", reason: "reason:manual", category: "elsewhere", settingsHint: false },
        ]);
    });

    it("narrows to one entry with `only`", () => {
        expect(gapsModalSpec(owner(), texts, "b").rows().map((r) => r.id)).toEqual(["b", "b"]);
    });

    it("passes the owner's actions and texts through", () => {
        const spec = gapsModalSpec(owner(), texts);
        spec.onFill(["a"]);
        spec.onOpenEntry("a");
        spec.onOpenSettings();
        expect(calls.fill).toHaveBeenCalledWith(["a"]);
        expect(calls.openEntry).toHaveBeenCalledWith("a");
        expect(calls.openSettings).toHaveBeenCalledOnce();
        expect(spec.texts).toBe(texts.modal);
    });
});

describe("listGaps", () => {
    it("counts fillable and elsewhere gaps and follows the owner's changes", () => {
        const cb = vi.fn();
        const off = vi.fn();
        const g = listGaps({} as App, owner({ onChange: (c) => (cb.mockImplementation(c), off) }), texts);
        expect(g.counts()).toEqual({ fillable: 1, elsewhere: 1 });
        expect(g.texts).toBe(texts.tabIcons);
        expect(g.onChange(() => undefined)).toBe(off);
    });

    it("counts distinct entries per category, not gaps", () => {
        const many: EntryGap[] = [
            { id: "a", gap: "totals", category: "fillable", reason: { kind: "never" } },
            { id: "a", gap: "cover", category: "fillable", reason: { kind: "never" } },
            { id: "b", gap: "cover", category: "fillable", reason: { kind: "never" } },
            { id: "a", gap: "seasonDates", category: "elsewhere", reason: { kind: "manual" } },
            { id: "c", gap: "cover", category: "elsewhere", reason: { kind: "manual" } },
            { id: "c", gap: "totals", category: "elsewhere", reason: { kind: "manual" } },
        ];
        expect(listGaps({} as App, owner({ gaps: () => many }), texts).counts()).toEqual({ fillable: 2, elsewhere: 2 });
    });

    it("opens the modal with the rows", () => {
        listGaps({} as App, owner(), texts).open();
        expect(document.body.querySelector(".modal")?.textContent).toContain("Title a");
    });
});

describe("detailGaps", () => {
    const many: EntryGap[] = [
        { id: "a", gap: "totals", category: "fillable", reason: { kind: "never" } },
        { id: "a", gap: "cover", category: "fillable", reason: { kind: "never" } },
        { id: "a", gap: "seasonDates", category: "elsewhere", reason: { kind: "manual" } },
        { id: "b", gap: "cover", category: "fillable", reason: { kind: "never" } },
    ];
    const press = (label: string): void => (Array.from(document.body.querySelectorAll("button")).find((b) => b.textContent === label) as HTMLButtonElement).click();

    it("counts the gaps of that entry per category", () => {
        const d = detailGaps({} as App, owner({ gaps: () => many }), texts, { refreshEntry: vi.fn() });
        expect(d.counts("a")).toEqual({ fillable: 2, elsewhere: 1 });
        expect(d.counts("b")).toEqual({ fillable: 1, elsewhere: 0 });
        expect(d.counts("zzz")).toEqual({ fillable: 0, elsewhere: 0 });
    });

    it("opens the dialog on that entry; fetching refreshes it once, without a question, and reports the diff", async () => {
        let current = many;
        const refreshEntry = vi.fn(() => {
            current = many.filter((g) => g.id !== "a" || g.gap === "seasonDates");
            return Promise.resolve("done" as const);
        });
        const d = detailGaps({} as App, owner({ gaps: () => current, fill: calls.fill }), texts, { refreshEntry });
        d.open("a");
        expect(document.body.querySelectorAll(".hoard-gaps__row")).toHaveLength(3);
        press("Fill 1");
        press("Fill 1");
        await vi.waitFor(() => expect(showGapsResult).toHaveBeenCalledOnce());
        expect(refreshEntry).toHaveBeenCalledOnce();
        expect(refreshEntry).toHaveBeenCalledWith("a");
        expect(calls.fill).not.toHaveBeenCalled();
        expect(showGapsResult).toHaveBeenCalledWith({ filled: 2, elsewhere: 0, open: 0 }, { refreshed: 1, failures: [], skipped: 0, cancelled: false });
    });

    it("does not open the entry again from a row; the click only closes the dialog", () => {
        const d = detailGaps({} as App, owner({ gaps: () => many }), texts, { refreshEntry: vi.fn() });
        d.open("a");
        (document.body.querySelector(".hoard-gaps__row") as HTMLButtonElement).click();
        expect(calls.openEntry).not.toHaveBeenCalled();
        expect(document.body.querySelector(".modal")).toBeNull();
    });

    it("reports a failed refresh with its reason", async () => {
        const d = detailGaps({} as App, owner({ gaps: () => many }), texts, { refreshEntry: () => Promise.resolve("nokey") });
        d.open("a");
        press("Fill 1");
        await vi.waitFor(() => expect(showGapsResult).toHaveBeenCalled());
        expect(showGapsResult).toHaveBeenLastCalledWith({ filled: 0, elsewhere: 0, open: 2 }, { refreshed: 0, failures: [{ id: "a", reason: "nokey" }], skipped: 0, cancelled: false });
    });

    it("follows the owner's changes", () => {
        const off = vi.fn();
        const d = detailGaps({} as App, owner({ onChange: () => off }), texts, { refreshEntry: vi.fn() });
        expect(d.onChange(() => undefined)).toBe(off);
    });
});

describe("ownerGaps", () => {
    it("follows every change source, a key change included", () => {
        vi.useFakeTimers();
        let keyChanged: () => void = () => undefined;
        const keys = (cb: () => void): (() => void) => {
            keyChanged = cb;
            return () => undefined;
        };
        const g = ownerGaps({ gaps: () => gaps }, { get: () => undefined }, [keys], { fill: calls.fill, openEntry: calls.openEntry, openSettings: calls.openSettings });
        const cb = vi.fn();
        g.onChange(cb);
        keyChanged();
        vi.advanceTimersByTime(150);
        expect(cb).toHaveBeenCalledOnce();
    });
});

describe("debouncedChanges", () => {
    it("folds many events of several sources into one call and stops after unsubscribe", () => {
        vi.useFakeTimers();
        const handlers: Array<() => void> = [];
        const offs = [vi.fn(), vi.fn()];
        const source = (i: number) => (cb: () => void) => {
            handlers[i] = cb;
            return offs[i] as () => void;
        };
        const cb = vi.fn();
        const off = debouncedChanges([source(0), source(1)])(cb);
        for (let i = 0; i < 50; i++) handlers[i % 2]?.();
        vi.advanceTimersByTime(149);
        expect(cb).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);
        expect(cb).toHaveBeenCalledOnce();
        handlers[0]?.();
        off();
        vi.advanceTimersByTime(500);
        expect(cb).toHaveBeenCalledOnce();
        expect(offs[0]).toHaveBeenCalledOnce();
        expect(offs[1]).toHaveBeenCalledOnce();
    });
});
