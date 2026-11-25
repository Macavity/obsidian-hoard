// Writes scripts/ide/obsidian-variables.css: every custom property Obsidian's own stylesheet (app.css) declares, read from
// the running Obsidian with the test vault. Only an IDE reads that file (so `var(--text-muted)` resolves); it is never bundled.
// Regenerate with `pnpm ide:css-vars` after an Obsidian update.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { ensureVault, evalJs, obs, REPO } from "./lib/cli.mjs";

const OUT = join(REPO, "scripts", "ide", "obsidian-variables.css");

// Names come from every rule of app.css (nested @media/@supports included), values from the body's computed style in the
// current theme; a variable the body does not resolve keeps the value of the rule that declares it.
const READ = `(() => {
  const sheet = [...document.styleSheets].find((s) => s.href && s.href.endsWith("/app.css"));
  const declared = new Map();
  const walk = (rules) => {
    for (const r of rules) {
      if (r.style) for (const p of r.style) if (p.startsWith("--") && !declared.has(p)) declared.set(p, r.style.getPropertyValue(p).trim());
      if (r.cssRules) walk(r.cssRules);
    }
  };
  walk(sheet.cssRules);
  const computed = getComputedStyle(document.body);
  const vars = {};
  for (const [name, value] of declared) vars[name] = computed.getPropertyValue(name).trim() || value;
  return JSON.stringify(vars);
})()`.replace(/\s*\n\s*/g, " ");

export function render(version, vars) {
    const names = Object.keys(vars).filter((n) => !n.startsWith("--hoard-")).sort();
    const body = names.map((n) => `    ${n}: ${vars[n]};`).join("\n");
    return `/* Reference only, never bundled or shipped: Obsidian's own CSS variables, so the IDE resolves var(--…) in our stylesheets.
   Read from Obsidian ${version} (${names.length} variables, values of the theme active when read).
   Regenerate with \`pnpm ide:css-vars\` (Obsidian running with hoard-test-vault). */

body {
${body}
}
`;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
    ensureVault();
    const vars = JSON.parse(evalJs(READ));
    const version = obs("version").trim().split(" ")[0]; // the app version, not the installer's
    writeFileSync(OUT, render(version, vars));
    console.log(`${OUT}: ${Object.keys(vars).filter((n) => !n.startsWith("--hoard-")).length} variables, Obsidian ${version}`);
}
