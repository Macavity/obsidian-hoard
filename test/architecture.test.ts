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

    it("allows new *Reader / *Writer / *Service / *Manager / *Cache / *Gateway in src/app", async () => {
        for (const name of ["FooManager", "FooService", "FooReader", "FooWriter", "FooCache", "FooGateway"]) {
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

const WRITER = "src/modules/watchlist/services/WatchlistWriter.ts";
const WRITER_TEST = "src/modules/watchlist/services/WatchlistWriter.test.ts";
const SETTINGS_SERVICE = "../../settings/services/SettingsService";

describe("architecture lint rules in modules and shared", () => {
    beforeAll(async () => {
        await lint("export {};", WRITER);
    }, 60_000);

    it("rejects Obsidian UI classes, UI files and i18n in a service", async () => {
        expect(await errorsOf(`import { Notice } from "obsidian";\nexport const n = Notice;`, WRITER, "no-restricted-imports")).toHaveLength(1);
        expect(await errorsOf(`import { Modal } from "../ui/Foo";\nexport const m = Modal;`, WRITER, "no-restricted-imports")).toHaveLength(1);
        expect(await errorsOf(`import { t } from "../../../shared/i18n";\nexport const x = t;`, WRITER, "no-restricted-imports")).toHaveLength(1);
        // storage files are in two blocks with this rule key; the later one must not drop the UI ban
        expect(await errorsOf(`import { Notice } from "obsidian";\nexport const n = Notice;`, "src/shared/storage/noteWrite.ts", "no-restricted-imports")).toHaveLength(1);
        expect(await errorsOf(`import { t } from "../../../shared/i18n";\nexport const x = t;`, "src/modules/settings/services/SettingsService.ts", "no-restricted-imports")).toHaveLength(1);
    });

    it("rejects new *Manager / *Service / *Reader / *Writer / *Cache / *Gateway outside src/app, allows it in a test", async () => {
        for (const name of ["FooManager", "FooService", "FooReader", "FooWriter", "FooCache", "FooGateway"]) {
            const code = `class ${name} {}\nexport const x = new ${name}();`;
            expect(await errorsOf(code, WRITER, "no-restricted-syntax")).toHaveLength(1);
            expect(await errorsOf(code, WRITER_TEST, "no-restricted-syntax")).toEqual([]);
        }
    });

    it("rejects imports past another module's exports.ts, in every form", async () => {
        const forms = [
            `import { SettingsService } from "${SETTINGS_SERVICE}";\nexport const x = SettingsService;`,
            `import type { SettingsRead } from "${SETTINGS_SERVICE}";\nexport type X = SettingsRead;`,
            `import "${SETTINGS_SERVICE}";\nexport {};`,
            `export const load = () => import("${SETTINGS_SERVICE}");`,
            `export { SettingsService } from "${SETTINGS_SERVICE}";`,
            `export * from "${SETTINGS_SERVICE}";`,
        ];
        for (const code of forms) expect(await errorsOf(code, WRITER, "no-restricted-paths")).toHaveLength(1);
        const throughExports = `import type { SettingsRead } from "../../settings/exports";\nexport type X = SettingsRead;`;
        expect(await errorsOf(throughExports, WRITER, "no-restricted-paths")).toEqual([]);
        const fromShared = `import type { WatchEntry } from "../../modules/watchlist/domain/model";\nexport type X = WatchEntry;`;
        expect(await errorsOf(fromShared, "src/shared/storage/noteWrite.ts", "no-restricted-paths")).toHaveLength(1);
    });

    it("allows test/ imports and a described @ts-expect-error only in src/**/*.test.ts", async () => {
        const code = `import { createFakeApp } from "../../../../test/helpers/fakeApp";\nexport const x = createFakeApp;`;
        expect(await errorsOf(code, WRITER_TEST, "no-restricted-imports")).toEqual([]);
        expect(await errorsOf(code, WRITER, "no-restricted-imports")).toHaveLength(1);
        expect(await errorsOf(`// @ts-expect-error -- reason given here\nexport const x: number = "a";`, WRITER_TEST, "ban-ts-comment")).toEqual([]);
    });

    it("rejects a type assertion in a file that reads outside data", async () => {
        expect(await errorsOf(`export const f = (v: unknown): string => v as string;`, WRITER, "no-unsafe-type-assertion")).toHaveLength(1);
    });
});

const UI = "src/modules/watchlist/ui/DetailModal.ts";

describe("architecture lint rules in the UI layer", () => {
    beforeAll(async () => {
        await lint("export {};", UI);
    }, 60_000);

    it("rejects UI importing shared/storage or src/app, in every form", async () => {
        const forms = [
            `import { noteFile } from "../../../shared/storage/noteWrite";\nexport const x = noteFile;`,
            `import type { Notify } from "../../../shared/storage/storageTypes";\nexport type X = Notify;`,
            `import { showLoadFailed } from "../../../app/notices";\nexport const x = showLoadFailed;`,
            `import type { WatchlistWiring } from "../../../app/wiring/watchlist";\nexport type X = WatchlistWiring;`,
        ];
        for (const code of forms) expect(await errorsOf(code, UI, "no-restricted-imports")).toHaveLength(1);
    });

    it("allows UI to import i18n, shared domain, the design system and its own services' interfaces", async () => {
        const code = [
            `import { t } from "../../../shared/i18n";`,
            `import { NEUTRAL_COLOR } from "../../../shared/domain/color";`,
            `import { renderTypeBadge } from "../../../design-system/TypeBadge";`,
            `import type { WatchlistWrite } from "../services/WatchlistWriter";`,
            `export const x = [t, NEUTRAL_COLOR, renderTypeBadge];`,
            `export type W = WatchlistWrite;`,
        ].join("\n");
        expect(await errorsOf(code, UI, "no-restricted-imports")).toEqual([]);
    });

    it("keeps the bans of the obsidianmd config in UI files", async () => {
        expect(await errorsOf(`import moment from "moment";\nexport const m = moment;`, UI, "no-restricted-imports")).toHaveLength(1);
    });
});

const ADD_UI = "src/modules/add/ui/AddWizardModal.ts";
const ADD_EXPORTS = "src/modules/add/exports.ts";
/** The watchlist file that implements the add dialog's provider: the real owner edge. */
const ADD_OWNER = "src/modules/watchlist/ui/watchlistAddFinder.ts";

describe("architecture lint rules for the add module", () => {
    beforeAll(async () => {
        await lint("export {};", ADD_UI);
    }, 60_000);

    it("lets the owner reach the add dialog only through its exports.ts", async () => {
        const internals = `import type { AddFinder } from "../../add/domain/provider";\nexport type X = AddFinder<unknown>;`;
        expect(await errorsOf(internals, ADD_OWNER, "no-restricted-paths")).toHaveLength(1);
        const throughExports = `import type { AddFinder } from "../../add/exports";\nexport type X = AddFinder<unknown>;`;
        expect(await errorsOf(throughExports, ADD_OWNER, "no-restricted-paths")).toEqual([]);
    });

    it("keeps the add dialog out of the internals of the module that implements it", async () => {
        const code = `import type { WatchEntry } from "../../watchlist/domain/model";\nexport type X = WatchEntry;`;
        expect(await errorsOf(code, ADD_UI, "no-restricted-paths")).toHaveLength(1);
    });

    it("holds the add UI to the UI layer rules", async () => {
        const storage = `import type { Notify } from "../../../shared/storage/storageTypes";\nexport type X = Notify;`;
        expect(await errorsOf(storage, ADD_UI, "no-restricted-imports")).toHaveLength(1);
        const app = `import { showLoadFailed } from "../../../app/notices";\nexport const x = showLoadFailed;`;
        expect(await errorsOf(app, ADD_UI, "no-restricted-imports")).toHaveLength(1);
    });

    it("lets exports.ts re-export by name from its own module only", async () => {
        expect(await errorsOf(`export type { AddKind } from "./domain/provider";`, ADD_EXPORTS, "no-restricted-syntax")).toEqual([]);
        expect(await errorsOf(`export const ADD = 1;`, ADD_EXPORTS, "no-restricted-syntax")).toHaveLength(1);
        expect(await errorsOf(`export * from "./domain/provider";`, ADD_EXPORTS, "no-restricted-syntax")).toHaveLength(1);
        expect(await errorsOf(`export type { Foo } from "../watchlist/exports";`, ADD_EXPORTS, "no-restricted-syntax")).toHaveLength(1);
    });
});
