import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { cwd } from "node:process";
import { describe, expect, it } from "vitest";

// Translated text must never reach note properties: the storage layer stays free of i18n imports.
const root = cwd();
const GUARDED_DIRS = ["src/shared/storage"];

function tsFiles(dir: string): string[] {
    if (!existsSync(join(root, dir))) return [];
    return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => {
        const path = `${dir}/${e.name}`;
        if (e.isDirectory()) return tsFiles(path);
        return e.name.endsWith(".ts") && !e.name.endsWith(".test.ts") ? [path] : [];
    });
}

describe("i18n import boundary", () => {
    it("storage files do not import i18n", () => {
        const offending = GUARDED_DIRS.flatMap(tsFiles).filter((file) =>
            readFileSync(join(root, file), "utf8")
                .split("\n")
                .some((line) => /from\s+['"][^'"]*i18n/.test(line)),
        );
        expect(offending).toEqual([]);
    });
});
