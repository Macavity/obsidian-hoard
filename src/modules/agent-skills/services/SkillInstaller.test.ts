import { describe, expect, it, vi } from "vitest";
import type { BundledSkill } from "./bundledSkills";
import { SkillInstaller, type SkillAdapter } from "./SkillInstaller";

class FakeAdapter implements SkillAdapter {
    files = new Map<string, string>();
    dirs = new Set<string>();
    writes: string[] = [];
    mkdirs: string[] = [];
    failWrite: (path: string) => boolean = () => false;
    exists(path: string) { return Promise.resolve(this.files.has(path) || this.dirs.has(path)); }
    mkdir(path: string) {
        const parent = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
        if (parent && !this.dirs.has(parent)) return Promise.reject(new Error(`no parent ${parent}`));
        this.mkdirs.push(path);
        this.dirs.add(path);
        return Promise.resolve();
    }
    read(path: string) {
        const v = this.files.get(path);
        return v === undefined ? Promise.reject(new Error("ENOENT")) : Promise.resolve(v);
    }
    write(path: string, data: string) {
        if (this.failWrite(path)) return Promise.reject(new Error(`cannot write ${path}`));
        this.writes.push(path);
        this.files.set(path, data);
        return Promise.resolve();
    }
}

const skillMd = (v: string) => `---\nname: hoard-migrate\ndescription: d\nmetadata:\n  version: "${v}"\n---\nbody`;
const skills = (v: string): BundledSkill[] => [{
    name: "hoard-migrate",
    files: [
        { path: "SKILL.md", content: skillMd(v) },
        { path: "references/a.md", content: "a" },
        { path: "references/b.md", content: "b" },
    ],
}];

describe("SkillInstaller.install", () => {
    it("writes every file under <target>/<skill>/ and creates folders stepwise", async () => {
        const fs = new FakeAdapter();
        const out = await new SkillInstaller(fs, skills("1.0.0"), "1.0.0").install([".agents/skills"]);
        expect(out).toEqual([{ target: ".agents/skills", ok: true }]);
        expect(fs.files.get(".agents/skills/hoard-migrate/SKILL.md")).toBe(skillMd("1.0.0"));
        expect(fs.files.get(".agents/skills/hoard-migrate/references/a.md")).toBe("a");
        expect(fs.files.get(".agents/skills/hoard-migrate/references/b.md")).toBe("b");
        expect(fs.mkdirs).toEqual([".agents", ".agents/skills", ".agents/skills/hoard-migrate", ".agents/skills/hoard-migrate/references"]);
    });

    it("keeps existing folders and a foreign file in the skill folder", async () => {
        const fs = new FakeAdapter();
        fs.dirs.add(".agents"); fs.dirs.add(".agents/skills"); fs.dirs.add(".agents/skills/hoard-migrate");
        fs.files.set(".agents/skills/hoard-migrate/mine.md", "mine");
        await new SkillInstaller(fs, skills("1.0.0"), "1.0.0").install([".agents/skills"]);
        expect(fs.files.get(".agents/skills/hoard-migrate/mine.md")).toBe("mine");
        expect(fs.mkdirs).not.toContain(".agents");
    });

    it("normalizes the target before use", async () => {
        const fs = new FakeAdapter();
        const out = await new SkillInstaller(fs, skills("1"), "1").install([" x\\y/ "]);
        expect(out).toEqual([{ target: "x/y", ok: true }]);
        expect(fs.files.has("x/y/hoard-migrate/SKILL.md")).toBe(true);
    });

    it("reports a failing target and still installs the others", async () => {
        const fs = new FakeAdapter();
        fs.failWrite = (p) => p.startsWith("bad/");
        const out = await new SkillInstaller(fs, skills("1"), "1").install(["bad", "good"]);
        expect(out[0]).toMatchObject({ target: "bad", ok: false });
        expect(out[0]?.error).toContain("cannot write");
        expect(out[1]).toEqual({ target: "good", ok: true });
        expect(fs.files.has("good/hoard-migrate/SKILL.md")).toBe(true);
    });

    it("reports a non-Error throw as text", async () => {
        const fs = new FakeAdapter();
        fs.write = vi.fn().mockRejectedValue("boom");
        const out = await new SkillInstaller(fs, skills("1"), "1").install(["t"]);
        expect(out).toEqual([{ target: "t", ok: false, error: "boom" }]);
    });

    it.each(["../x", "a/..", "/etc", "C:\\x", "~/x", ""])("rejects %j without writing", async (target) => {
        const fs = new FakeAdapter();
        const out = await new SkillInstaller(fs, skills("1"), "1").install([target]);
        expect(out).toHaveLength(1);
        expect(out[0]).toMatchObject({ target, ok: false });
        expect(out[0]?.error).toBeTruthy();
        expect(fs.writes).toEqual([]);
        expect(fs.mkdirs).toEqual([]);
    });

    it("stops before the next file once stopped() is true", async () => {
        const fs = new FakeAdapter();
        let n = 0;
        const out = await new SkillInstaller(fs, skills("1"), "1").install(["a", "b"], () => n++ >= 2);
        expect(fs.writes).toHaveLength(2);
        expect(out.every((o) => !o.ok)).toBe(true);
        expect(out.map((o) => o.target)).toEqual(["a", "b"]);
        expect(out[0]?.error).toBe("stopped");
    });

    it("does nothing when already stopped", async () => {
        const fs = new FakeAdapter();
        await new SkillInstaller(fs, skills("1"), "1").install(["a"], () => true);
        expect(fs.writes).toEqual([]);
        expect(fs.mkdirs).toEqual([]);
    });
});

describe("SkillInstaller.state", () => {
    it("is missing before, current after install, outdated after a version change", async () => {
        const fs = new FakeAdapter();
        const v1 = new SkillInstaller(fs, skills("1.0.0"), "1.0.0");
        expect(await v1.state([".agents/skills"])).toBe("missing");
        await v1.install([".agents/skills"]);
        expect(await v1.state([".agents/skills"])).toBe("current");
        expect(await new SkillInstaller(fs, skills("2.0.0"), "2.0.0").state([".agents/skills"])).toBe("outdated");
    });

    it("is outdated when SKILL.md is unreadable or has no version", async () => {
        const fs = new FakeAdapter();
        fs.files.set("t/hoard-migrate/SKILL.md", "no frontmatter");
        const inst = new SkillInstaller(fs, skills("1"), "1");
        expect(await inst.state(["t"])).toBe("outdated");
        fs.read = () => Promise.reject(new Error("io"));
        expect(await inst.state(["t"])).toBe("outdated");
    });

    it("combines over every target, ignores rejected ones, and is missing without targets", async () => {
        const fs = new FakeAdapter();
        const inst = new SkillInstaller(fs, skills("1"), "1");
        await inst.install(["a"]);
        expect(await inst.state(["a", "b"])).toBe("current");
        expect(await inst.state(["a", "../x"])).toBe("current");
        expect(await inst.state([])).toBe("missing");
    });
});
