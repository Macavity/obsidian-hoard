#!/usr/bin/env node
// Fails when a `button.hoard-*` rule under src/ sets padding without `:not(.clickable-icon)`: on tablets Obsidian's
// `.is-tablet button:not(.clickable-icon)` would override it. Runs from `pnpm lint`; the logic is tested in
// scripts/lib/button-padding.test.mjs.

import { readFileSync } from "fs";
import { dirname, join, relative } from "path";
import { fileURLToPath } from "url";
import process from "process";
import { stylesheetFiles } from "./check-css-classes.mjs";
import { unguardedButtonSelectors } from "./lib/button-padding.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const findings = stylesheetFiles().flatMap((file) =>
    unguardedButtonSelectors(readFileSync(file, "utf8")).map((selector) => `${relative(root, file)}: ${selector}`),
);

if (findings.length) {
    console.error("Button rules that set padding need :not(.clickable-icon), or Obsidian's .is-tablet button rule overrides them:");
    for (const f of findings) console.error(`  ${f}`);
    process.exit(1);
}
console.log("✓ Every button padding survives the tablet rule");
