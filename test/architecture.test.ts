import { describe, it, expect, beforeAll } from "vitest";
import { ESLint } from "eslint";
import process from "node:process";

// Real file paths, so type-aware linting resolves them.
// With CI=true typescript-eslint infers single-run mode, which assumes file contents never differ from disk; the
// lintText calls below lint code that is not on disk under those paths, so single-run mode reports nothing.
process.env.TSESTREE_SINGLE_RUN = "false";
const eslint = new ESLint();
const APP = "src/app/main.ts";

async function lint(code: string, filePath: string) {
    const [result] = await eslint.lintText(code, { filePath });
    return result?.messages ?? [];
}

const errorsOf = async (code: string, filePath: string, rulePart: string) =>
    (await lint(code, filePath)).filter((m) => m.ruleId?.includes(rulePart));

describe("architecture lint rules", () => {
    // The first lintText builds the TypeScript program for type-aware rules; on CI that exceeds the 5 s test timeout.
    beforeAll(async () => {
        await lint("export {};", APP);
    }, 60_000);

    it("allows new *Reader / *Writer / *Service / *Manager in src/app", async () => {
        for (const name of ["FooManager", "FooService", "FooReader", "FooWriter"]) {
            expect(await errorsOf(`class ${name} {}\nexport const x = new ${name}();`, APP, "no-restricted-syntax")).toEqual([]);
        }
    });

    it("rejects the identifier deps, also in src/app", async () => {
        const m = await errorsOf(`export const f = (deps: number) => deps;`, APP, "no-restricted-syntax");
        expect(m.length).toBeGreaterThan(0);
        expect(m[0]?.message).toContain("docs/technical-framework.md");
    });

    it("allows this.app in src/app", async () => {
        expect(await errorsOf(`export class X { app = 1; f() { return this.app; } }`, APP, "no-restricted-syntax")).toEqual([]);
    });

    it("keeps the inline-style rule in src/app", async () => {
        expect(await errorsOf(`export const f = (el: HTMLElement) => { el.style.color = "red"; };`, APP, "no-restricted-syntax")).toHaveLength(1);
    });

    it("rejects @ts-ignore and, in src, @ts-expect-error", async () => {
        expect(await errorsOf(`// @ts-ignore\nexport const x: number = 1;`, APP, "ban-ts-comment")).toHaveLength(1);
        expect(await errorsOf(`// @ts-expect-error -- reason given here\nexport const x: number = "a";`, APP, "ban-ts-comment")).toHaveLength(1);
    });

    it("rejects an eslint-disable comment in src", async () => {
        const m = await lint(`// eslint-disable-next-line no-console -- reason\nconsole.log(1);\nexport {};`, APP);
        expect(m.some((x) => x.ruleId === "no-console")).toBe(true);
    });

    it("rejects an empty function body, also in src/app", async () => {
        expect(await errorsOf(`export function f(): void {}`, APP, "no-empty-function")).toHaveLength(1);
    });

    it("rejects src importing from test/ and test/ importing src", async () => {
        expect(await errorsOf(`import { findNewerObsidianApis } from "../../test/helpers/obsidianSince";\nexport const x = findNewerObsidianApis;`, APP, "no-restricted-imports")).toHaveLength(1);
        expect(await errorsOf(`import HoardPlugin from "../src/app/main";\nexport const x = HoardPlugin;`, "test/setup.ts", "no-restricted-imports")).toHaveLength(1);
    });

    it("allows @ts-expect-error with a description in test/, rejects it without", async () => {
        const file = "test/minAppVersion.test.ts";
        expect(await errorsOf(`// @ts-expect-error -- reason given here\nexport const x: number = "a";`, file, "ban-ts-comment")).toEqual([]);
        expect(await errorsOf(`// @ts-expect-error\nexport const x: number = "a";`, file, "ban-ts-comment")).toHaveLength(1);
    });
});

// Cases that need a path under src/modules, src/shared or src/design-system arrive with the first module:
// - UI / service layer imports (UI must not reach storage, services must not import UI or Notice)
// - `new *Manager|*Service|*Reader|*Writer` outside src/app, allowed in *.test.ts
// - module barrel: imports past exports.ts rejected (value, type, side-effect, dynamic, re-export, export *)
// - exports.ts form: named re-exports of the own module only
// - imports from test/ allowed in src/**/*.test.ts
// - @ts-expect-error with a description allowed in src/**/*.test.ts
