import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { findUserFiles, lostUserFiles, untrackedFiles } from "./vault-sync.mjs";

const dirs = [];
const temp = () => {
    const d = mkdtempSync(join(tmpdir(), "hoard-vault-sync-"));
    dirs.push(d);
    return d;
};
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

const put = (root, rel, text = "x") => {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), text);
};
const git = (cwd, ...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd, stdio: "ignore" });

/** A git repo whose hoard-test-vault/ versions `tracked` and holds `untracked` besides. */
function repo(tracked, untracked = []) {
    const root = temp();
    git(root, "init", "-q");
    for (const f of tracked) put(root, `hoard-test-vault/${f}`);
    git(root, "add", ".");
    git(root, "commit", "-q", "-m", "init", "--allow-empty");
    for (const f of untracked) put(root, `hoard-test-vault/${f}`);
    return join(root, "hoard-test-vault");
}

describe("findUserFiles", () => {
    const none = () => false;

    it("reports untracked fixture files of the checkout, not Obsidian's local state", () => {
        const untracked = ["Mine.md", ".obsidian/plugins/hoard/data.json", ".obsidian/workspace.json", ".trash/old.md", "Notes/b.md"];
        expect(findUserFiles({ untracked, inFixtures: none })).toEqual({ checkout: ["Mine.md", "Notes/b.md"], mirror: [] });
    });

    it("reports untracked files of the mirror target without a fixture at that path", () => {
        const inFixtures = (rel) => rel === "Welcome.md";
        const mirrorUntracked = ["Welcome.md", "Mine.md", ".obsidian/themes/x/theme.css"];
        expect(findUserFiles({ untracked: [], mirrorUntracked, inFixtures })).toEqual({ checkout: [], mirror: ["Mine.md"] });
    });

    it("ignores the mirror target without mirroring", () => {
        expect(findUserFiles({ untracked: [], mirrorUntracked: null, inFixtures: none })).toEqual({ checkout: [], mirror: [] });
    });
});

describe("untrackedFiles", () => {
    it("lists untracked files of a git vault, ignored ones excluded", () => {
        const vault = repo(["Welcome.md"], ["Mine.md", "Notes/b.md", "ignored.tmp"]);
        writeFileSync(join(dirname(vault), ".gitignore"), "*.tmp\n");
        expect(untrackedFiles(vault).sort()).toEqual(["Mine.md", "Notes/b.md"]);
    });

    it("lists every file when the vault is not in a repository, and nothing when it is missing", () => {
        const root = temp();
        const vault = join(root, "hoard-test-vault");
        put(vault, "a.md");
        put(vault, ".obsidian/app.json");
        expect(untrackedFiles(vault).sort()).toEqual([".obsidian/app.json", "a.md"]);
        expect(untrackedFiles(join(root, "missing"))).toEqual([]);
    });
});

describe("lostUserFiles", () => {
    it("finds nothing for a clean checkout that is its own vault", () => {
        const fixtures = repo(["Welcome.md"]);
        expect(lostUserFiles(fixtures, fixtures)).toEqual({ checkout: [], mirror: [] });
    });

    it("finds untracked files in the checkout and in the target, but not fixture paths", () => {
        const fixtures = repo(["Welcome.md"], ["Draft.md"]);
        const target = repo(["Welcome.md"], ["Mine.md", "Draft.md"]);
        expect(lostUserFiles(fixtures, target)).toEqual({ checkout: ["Draft.md"], mirror: ["Mine.md"] });
    });

    it("reports everything but local state and fixture paths when the target is not versioned", () => {
        const fixtures = repo(["Welcome.md"]);
        const root = temp();
        const target = join(root, "hoard-test-vault");
        put(target, "Welcome.md");
        put(target, "Mine.md");
        put(target, ".obsidian/plugins/hoard/data.json");
        expect(lostUserFiles(fixtures, target)).toEqual({ checkout: [], mirror: ["Mine.md"] });
    });
});
