#!/usr/bin/env node
// Fails when the stylesheet (any .css under src/) defines a class that no source file references (dead CSS).
// Runs from `pnpm lint`; the same check is a unit test in scripts/lib/css-classes.test.mjs.

import { readFileSync, readdirSync } from "fs";
import { join, dirname, relative, resolve } from "path";
import { fileURLToPath } from "url";
import process from "process";
import { checkCssClasses, classesInCss, notBem, shortTokens } from "./lib/css-classes.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Classes Obsidian renders itself; the stylesheet only hooks into them. */
export const OBSIDIAN_CLASSES = [];

export function sourceFiles(dir = join(root, "src")) {
    return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const p = join(dir, e.name);
        return e.isDirectory() ? sourceFiles(p) : e.name.endsWith(".ts") && !e.name.endsWith(".test.ts") ? [p] : [];
    });
}

/** Every .css file under `dir` (the stylesheets sit beside their components), sorted by path. */
export function stylesheetFiles(dir = join(root, "src")) {
    return readdirSync(dir, { withFileTypes: true })
        .flatMap((e) => {
            const p = join(dir, e.name);
            return e.isDirectory() ? stylesheetFiles(p) : e.name.endsWith(".css") ? [p] : [];
        })
        .sort();
}

/** Stylesheets (absolute paths) the entry does not @import: they never reach dist/styles.css, yet the class check would read them. */
export function unimportedPartials(entry, indexCss, partials) {
    const imported = new Set([...indexCss.matchAll(/^@import "(.+?)";/gm)].map((m) => resolve(dirname(entry), m[1])));
    return partials.filter((f) => f !== entry && !imported.has(f));
}

export function runCheck() {
    const entry = join(root, "src", "styles", "index.css");
    const files = stylesheetFiles();
    const css = files.map((p) => readFileSync(p, "utf8")).join("\n");
    const names = [...classesInCss(css)];
    return {
        ...checkCssClasses({
            css,
            sources: sourceFiles().map((p) => readFileSync(p, "utf8")),
            allowlist: OBSIDIAN_CLASSES,
        }),
        unimported: unimportedPartials(entry, readFileSync(entry, "utf8"), files).map((f) => relative(root, f)),
        shortTokens: shortTokens(names),
        notBem: notBem(names),
    };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    const { unreferenced, staleAllowlist, unimported, shortTokens: short, notBem: nonBem } = runCheck();
    if (unreferenced.length) console.error(`Dead CSS: no source references ${unreferenced.map((c) => `.${c}`).join(", ")}`);
    if (staleAllowlist.length) console.error(`Stale OBSIDIAN_CLASSES entries in scripts/check-css-classes.mjs: ${staleAllowlist.join(", ")}`);
    if (unimported.length) console.error(`Not imported by src/styles/index.css: ${unimported.join(", ")}`);
    if (short.length) console.error(`Abbreviated name parts (spell them out or extend ALLOWED_SHORT): ${short.map((c) => `.${c}`).join(", ")}`);
    if (nonBem.length) console.error(`Not hoard-<block>[__<element>][--<modifier>]: ${nonBem.map((c) => `.${c}`).join(", ")}`);
    if (unreferenced.length || staleAllowlist.length || unimported.length || short.length || nonBem.length) process.exit(1);
    console.log("✓ Every CSS class is referenced");
}
