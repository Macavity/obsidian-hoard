import { describe, expect, it } from "vitest";
import { DEFAULT_TARGETS, readTargets, resolveTarget, TARGETS_KEY } from "./targets";

describe("resolveTarget", () => {
    it.each([
        [".agents/skills", ".agents/skills"],
        [" .github/skills/ ", ".github/skills"],
        ["a\\b", "a/b"],
        ["a/./b//c", "a/b/c"],
        ["a/../b", "b"],
        ["a/b/../c", "a/c"],
    ])("accepts %j", (input, path) => expect(resolveTarget(input)).toEqual({ ok: true, path }));

    it.each([
        ["", "empty"], ["   ", "empty"],
        ["/etc", "absolute"], ["\\etc", "absolute"], ["C:\\x", "absolute"], ["c:/x", "absolute"], ["~/x", "absolute"], ["~", "absolute"],
        ["../x", "outside"], ["a/../../x", "outside"], ["a/..", "outside"], ["..", "outside"], [".", "outside"], ["./", "outside"],
        ["a\\..\\..\\x", "outside"], ["a\0b", "outside"],
    ])("rejects %j as %s", (input, reason) => expect(resolveTarget(input)).toEqual({ ok: false, reason }));
});

describe("readTargets", () => {
    it("normalizes, drops rejected entries and duplicates", () => {
        expect(readTargets([".a/b/", "../x", 3, "/etc", ".a/b", "c\\d"])).toEqual([".a/b", "c/d"]);
    });
    it("gives undefined for a non-array", () => {
        expect(readTargets("x")).toBeUndefined();
        expect(readTargets(undefined)).toBeUndefined();
    });
    it("keeps an empty list", () => expect(readTargets([])).toEqual([]));
});

describe("constants", () => {
    it("exposes defaults and the store key", () => {
        expect(DEFAULT_TARGETS).toEqual([".agents/skills", ".claude/skills"]);
        expect(TARGETS_KEY).toBe("agentSkillTargets");
    });
});

describe("resolveTarget after normalizing", () => {
    it.each(["./C:/Windows", "a/../C:\\Users\\x", "x/C:y", "./~/x", "a/../~"])("rejects %j, absolute once folded", (input) => {
        expect(resolveTarget(input)).toEqual({ ok: false, reason: "absolute" });
    });

    it("accepts a folder whose name merely starts with a tilde", () => {
        expect(resolveTarget("~archive/skills")).toEqual({ ok: true, path: "~archive/skills" });
    });

    it.each([".agents/skills", " .github/skills/ ", "a\\b", "a/./b/../c", "~archive/skills"])("is stable for the accepted %j", (input) => {
        const first = resolveTarget(input);
        expect(first.ok && resolveTarget(first.path)).toEqual(first);
    });
});
