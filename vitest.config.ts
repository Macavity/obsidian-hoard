import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
    plugins: [
        {
            // mirrors esbuild's `.md` text loader
            name: "markdown-as-text",
            transform(code, id) {
                if (!id.endsWith(".md")) return null;
                return { code: `export default ${JSON.stringify(code)};`, map: null };
            },
        },
    ],
    resolve: {
        alias: {
            obsidian: fileURLToPath(new URL("./test/__mocks__/obsidian.ts", import.meta.url)),
        },
    },
    test: {
        environment: "happy-dom",
        setupFiles: ["test/setup.ts"],
        include: ["src/**/*.test.ts", "test/**/*.test.ts", "scripts/**/*.test.mjs"],
        coverage: {
            // Istanbul JSON feeds fallow's CRAP scores (see `health.coverage` in .fallowrc.json).
            provider: "istanbul",
            reporter: ["json"],
            reportsDirectory: "coverage",
            // Only TypeScript: a stylesheet yields no instrumented coverage, which breaks the uncovered-file pass.
            include: ["src/**/*.ts", "test/domPolyfills.ts"],
            // vitest excludes `test/**` by default; the setup polyfills, test fakes and e2e helpers should count.
            exclude: ["**/*.test.ts", "test/__mocks__/**"],
        },
    },
});
