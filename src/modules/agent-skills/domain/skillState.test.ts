import { describe, expect, it } from "vitest";
import { installedVersion, overallState, skillState } from "./skillState";

const md = (meta: string) => `---\nname: hoard-migrate\ndescription: Does things: with colons.\n${meta}---\n\nbody\nversion: "9"\n`;

describe("installedVersion", () => {
    it("reads a quoted metadata.version", () => expect(installedVersion(md('metadata:\n  version: "1.2.3"\n'))).toBe("1.2.3"));
    it("reads single-quoted and bare values", () => {
        expect(installedVersion(md("metadata:\n  version: '1.0.0'\n"))).toBe("1.0.0");
        expect(installedVersion(md("metadata:\n  version: 2.0.0-beta.1\n"))).toBe("2.0.0-beta.1");
    });
    it("handles CRLF and keys after version", () => {
        expect(installedVersion(md('metadata:\n  version: "1.2.3"\n  other: x\n').replaceAll("\n", "\r\n"))).toBe("1.2.3");
    });
    it("ignores a top-level version and the body", () => {
        expect(installedVersion(md('version: "5"\n'))).toBeUndefined();
        expect(installedVersion(md("metadata:\n  other: x\n"))).toBeUndefined();
    });
    it("ignores version under a different parent", () => expect(installedVersion(md('other:\n  version: "5"\nmetadata:\n  x: y\n'))).toBeUndefined());
    it("is undefined without frontmatter or with an unclosed one", () => {
        expect(installedVersion("just text")).toBeUndefined();
        expect(installedVersion('---\nmetadata:\n  version: "1"\n')).toBeUndefined();
    });
    it("is undefined for an empty value", () => expect(installedVersion(md("metadata:\n  version:\n"))).toBeUndefined());
});

describe("skillState", () => {
    it("is missing without an installed version", () => expect(skillState(undefined, "1.0.0")).toBe("missing"));
    it("is current for the same version", () => expect(skillState("1.0.0", "1.0.0")).toBe("current"));
    it("is outdated for another or unreadable version", () => {
        expect(skillState("0.9.0", "1.0.0")).toBe("outdated");
        expect(skillState("", "1.0.0")).toBe("outdated");
    });
});

describe("overallState", () => {
    it.each([
        [[], "missing"],
        [["missing", "missing"], "missing"],
        [["current", "current"], "current"],
        [["current", "missing"], "current"],
        [["missing", "outdated"], "outdated"],
        [["current", "outdated", "missing"], "outdated"],
    ] as const)("%j gives %s", (states, expected) => expect(overallState(states)).toBe(expected));
});
