import { describe, it, expect } from "vitest";
import { findDisableIssues, findFallowIgnores } from "./eslint-disables.mjs";
import { scannedFiles } from "../check-eslint-disables.mjs";

describe("eslint-disable checks", () => {
  it("accepts a directive with a -- description", () => {
    expect(findDisableIssues(["// eslint-disable-next-line no-console -- cli output"])).toEqual([]);
  });

  it("accepts a description on the previous comment line", () => {
    const lines = ["// reason: the API has no types", "// eslint-disable-next-line @typescript-eslint/no-unsafe-call"];
    expect(findDisableIssues(lines)).toEqual([]);
  });

  it("reports a directive without a description", () => {
    const issues = findDisableIssues(["const a = 1;", "// eslint-disable-next-line no-console"]);
    expect(issues).toEqual([{ line: 2, content: "// eslint-disable-next-line no-console", problem: "missing description" }]);
  });

  it("reports disallowed rules, also inside a comma-separated list", () => {
    const line = "// eslint-disable-next-line no-console, @typescript-eslint/no-explicit-any -- old API";
    expect(findDisableIssues([line])).toEqual([
      { line: 1, content: line, problem: 'rule "@typescript-eslint/no-explicit-any" cannot be disabled' },
    ]);
  });

  it("reports both problems of one line", () => {
    const line = "// eslint-disable-next-line obsidianmd/no-static-styles-assignment";
    expect(findDisableIssues([line]).map((i) => i.problem)).toEqual([
      "missing description",
      'rule "obsidianmd/no-static-styles-assignment" cannot be disabled',
    ]);
  });

  it("does not match a rule name that is only a prefix", () => {
    expect(findDisableIssues(["// eslint-disable-next-line obsidianmd/ui/sentence-case-x -- ok"])).toEqual([]);
  });

  it("ignores lines without a directive", () => {
    expect(findDisableIssues(["// eslint is great", "let x;"])).toEqual([]);
  });

  it.each([
    "// fallow-ignore-next-line",
    "// fallow-ignore-file",
    "// fallow-ignore-next-line boundary-violation",
    "// fallow-ignore-next-line unused-export",
    "// fallow-ignore-file circular-dependency",
  ])("rejects every fallow-ignore form: %s", (line) => {
    expect(findFallowIgnores([line])).toEqual([
      { line: 1, content: line, problem: "fallow exceptions need the maintainer's approval (see docs/technical-framework.md)" },
    ]);
  });

  it("lets lines without fallow-ignore pass", () => {
    expect(findFallowIgnores(["// fallow is great", "let x;"])).toEqual([]);
  });

  it("is refused in TypeScript and in CSS comments", () => {
    expect(findFallowIgnores(["// fallow-ignore-next-line unused-export -- x"])).toHaveLength(1);
    expect(findFallowIgnores(["/* fallow-ignore css-duplicate-block */"])).toHaveLength(1);
    expect(findFallowIgnores([".hoard-a { color: red; }"])).toEqual([]);
  });

  it("scans the stylesheet and the TypeScript sources", () => {
    const files = scannedFiles().map((f) => f.replace(/\\/g, "/"));
    expect(files.some((f) => f.endsWith("/src/styles/index.css"))).toBe(true);
    expect(files.some((f) => f.endsWith("/src/app/main.ts"))).toBe(true);
  });
});
