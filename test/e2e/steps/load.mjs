// Step "load": Obsidian loads and enables the plugin built from this checkout.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { assert, evalJs, REPO, waitFor } from "../../../scripts/lib/cli.mjs";

const LOADED = "String(app.workspace.layoutReady && !!app.plugins.plugins['hoard'] && app.plugins.enabledPlugins.has('hoard'))";
const MANIFEST = "JSON.stringify(app.plugins.plugins['hoard'].manifest)";

async function run(ctx) {
	await waitFor(() => evalJs(LOADED) === "true", 30000, 500);
	const { id, version } = JSON.parse(evalJs(MANIFEST));
	assert(id === "hoard", "plugin manifest id");
	const expected = JSON.parse(readFileSync(join(REPO, "package.json"), "utf8")).version;
	if (version !== expected) ctx.fail(`version expected ${expected}, got ${version}`);
	ctx.shot("loaded");
}

export const loadStep = { name: "load", run };
