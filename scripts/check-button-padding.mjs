#!/usr/bin/env node
// Fails when a hoard button rule under src/ sets padding without `:not(.clickable-icon)` (on tablets Obsidian's
// `.is-tablet button:not(.clickable-icon)` would override it), or when a guarded rule sets more than padding (its raised
// specificity would beat the component rules). Runs from `pnpm lint`; the logic is tested in
// scripts/lib/button-padding.test.mjs.

import { readFileSync } from "fs";
import { dirname, join, relative } from "path";
import { fileURLToPath } from "url";
import process from "process";
import { stylesheetFiles } from "./check-css-classes.mjs";
import { buttonPaddingViolations } from "./lib/button-padding.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const MESSAGES = {
    unguarded: "Button rules that set padding need :not(.clickable-icon), or Obsidian's .is-tablet button rule overrides them:",
    "guarded-extra": "Rules with :not(.clickable-icon) may set padding only; move the other properties to the unguarded rule:",
};

const findings = stylesheetFiles().flatMap((file) =>
    buttonPaddingViolations(readFileSync(file, "utf8")).map((v) => ({ ...v, where: `${relative(root, file)}: ${v.selector}` })),
);

for (const [reason, message] of Object.entries(MESSAGES)) {
    const hits = findings.filter((f) => f.reason === reason);
    if (!hits.length) continue;
    console.error(message);
    for (const f of hits) console.error(`  ${f.where}`);
}
if (findings.length) process.exit(1);
console.log("✓ Every button padding survives the tablet rule");
