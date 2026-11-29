import type { App } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { EntryGap } from "../../shared/domain/gaps";
import { debouncedChanges, gapsModalSpec, type GapsTexts, listGaps, type OwnerGaps, ownerGaps } from "./gapsSpec";

const texts: GapsTexts = {
    icons: { fillable: (n) => `fillable ${n}`, elsewhere: (n) => `elsewhere ${n}` },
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
    vi.useRealTimers();
    document.body.empty();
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
        expect(g.texts).toBe(texts.icons);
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
