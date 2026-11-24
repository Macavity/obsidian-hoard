import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { compareVersions, isPrerelease, bumpFiles, checkConsistency, decideRelease, parseLsRemoteTags } from "./release-versions.mjs";

const json = (p) => JSON.parse(readFileSync(p, "utf8"));

describe("compareVersions", () => {
    it.each([
        ["0.5.0", "0.4.0", 1],
        ["0.4.0", "0.4.0", 0],
        ["0.5.0", "0.5.0-beta.2", 1],
        ["0.5.0-beta.10", "0.5.0-beta.2", 1],
        ["0.5.0-beta.0", "0.4.0", 1],
        ["0.10.0", "0.9.9", 1],
        ["0.4.0", "0.5.0", -1],
    ])("%s vs %s", (a, b, sign) => expect(Math.sign(compareVersions(a, b))).toBe(sign));

    it("rejects a v prefix", () => expect(() => compareVersions("v1.0.0", "1.0.0")).toThrow());
});

describe("isPrerelease", () => {
    it("tells beta from stable", () => {
        expect(isPrerelease("0.5.0-beta.1")).toBe(true);
        expect(isPrerelease("0.5.0")).toBe(false);
    });
});

describe("bumpFiles", () => {
    const manifest = { version: "0.4.0", minAppVersion: "1.11.5" };
    const versions = { "0.4.0": "1.11.5" };

    it("leaves manifest and versions alone for a beta", () =>
        expect(bumpFiles({ target: "0.5.0-beta.0", manifest, versions })).toBeNull());

    it("writes a stable version, also when minAppVersion did not change", () =>
        expect(bumpFiles({ target: "0.5.0", manifest, versions })).toEqual({
            manifest: { version: "0.5.0", minAppVersion: "1.11.5" },
            versions: { "0.4.0": "1.11.5", "0.5.0": "1.11.5" },
        }));

    it("does not mutate its input", () => {
        bumpFiles({ target: "0.5.0", manifest, versions });
        expect(manifest.version).toBe("0.4.0");
        expect(Object.keys(versions)).toEqual(["0.4.0"]);
    });
});

describe("checkConsistency", () => {
    const manifest = { version: "0.4.0", minAppVersion: "1.11.5" };
    const versions = { "0.4.0": "1.11.5" };

    it("accepts equal versions", () =>
        expect(checkConsistency({ packageVersion: "0.4.0", manifest, versions })).toEqual([]));
    it("accepts a beta above stable", () =>
        expect(checkConsistency({ packageVersion: "0.5.0-beta.1", manifest, versions })).toEqual([]));
    it("rejects a beta not above stable", () =>
        expect(checkConsistency({ packageVersion: "0.4.0-beta.1", manifest, versions })).not.toEqual([]));
    it("rejects a stable package version that differs from the manifest", () =>
        expect(checkConsistency({ packageVersion: "0.5.0", manifest, versions })).not.toEqual([]));
    it("rejects a manifest version missing from versions.json", () =>
        expect(checkConsistency({ packageVersion: "0.4.0", manifest, versions: {} })).not.toEqual([]));
    it("rejects a versions.json minimum above the manifest's", () =>
        expect(checkConsistency({ packageVersion: "0.4.0", manifest, versions: { "0.4.0": "1.12.0" } })).not.toEqual([]));
    it("accepts a minAppVersion raised ahead of the next stable release", () =>
        expect(checkConsistency({ packageVersion: "0.5.0-beta.0", manifest: { version: "0.4.0", minAppVersion: "1.13.0" }, versions })).toEqual([]));
    it("rejects a prerelease key in versions.json", () =>
        expect(checkConsistency({ packageVersion: "0.4.0", manifest, versions: { ...versions, "0.5.0-beta.0": "1.11.5" } })).not.toEqual([]));
    it("holds for the repository files", () =>
        expect(checkConsistency({
            packageVersion: json("package.json").version,
            manifest: json("manifest.json"),
            versions: json("versions.json"),
        })).toEqual([]));
});

describe("decideRelease", () => {
    const push = { type: "branch", name: "main" };
    const base = { stable: "0.4.0", latest: "0.4.0", tags: ["0.4.0"], ref: push, event: "push" };

    it("does nothing on a dependency-only package.json change", () =>
        expect(decideRelease(base)).toEqual({ kind: "none", version: null }));
    it("releases a new beta", () =>
        expect(decideRelease({ ...base, latest: "0.5.0-beta.0" })).toEqual({ kind: "beta", version: "0.5.0-beta.0" }));
    it("does not re-release a tagged beta", () =>
        expect(decideRelease({ ...base, latest: "0.5.0-beta.0", tags: ["0.4.0", "0.5.0-beta.0"] }).kind).toBe("none"));
    it("releases a promoted stable", () =>
        expect(decideRelease({ ...base, stable: "0.5.0", latest: "0.5.0", tags: ["0.4.0", "0.5.0-beta.0"] })).toEqual({ kind: "stable", version: "0.5.0" }));
    it("releases a stable without a beta", () =>
        expect(decideRelease({ ...base, stable: "0.4.1", latest: "0.4.1" })).toEqual({ kind: "stable", version: "0.4.1" }));
    it("accepts a pushed stable tag", () =>
        expect(decideRelease({ ...base, ref: { type: "tag", name: "0.4.0" } })).toEqual({ kind: "stable", version: "0.4.0" }));
    it("accepts a pushed beta tag", () =>
        expect(decideRelease({ ...base, latest: "0.5.0-beta.1", ref: { type: "tag", name: "0.5.0-beta.1" } })).toEqual({ kind: "beta", version: "0.5.0-beta.1" }));
    it("fails on a mismatching tag", () =>
        expect(decideRelease({ ...base, ref: { type: "tag", name: "0.3.9" } }).error).toBeTruthy());
    it("publishes nothing on a manual run with nothing new", () =>
        expect(decideRelease({ ...base, event: "workflow_dispatch" })).toEqual({ kind: "none", version: null }));
    it("releases an untagged stable on a manual run", () =>
        expect(decideRelease({ ...base, stable: "0.4.1", latest: "0.4.1", event: "workflow_dispatch" })).toEqual({ kind: "stable", version: "0.4.1" }));
});

describe("parseLsRemoteTags", () => {
    it("drops peeled refs", () =>
        expect(parseLsRemoteTags("a\trefs/tags/0.4.0\nb\trefs/tags/0.4.0^{}\nc\trefs/tags/0.5.0-beta.0\n")).toEqual(["0.4.0", "0.5.0-beta.0"]));
});
