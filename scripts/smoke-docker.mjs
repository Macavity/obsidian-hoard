// Runs the smoke specs in a Linux container on a virtual display: no window, no focus change, nothing shared with the
// user's own Obsidian, and as many runs side by side as wanted. The image holds the dependencies and is rebuilt when the
// lockfile or the Dockerfile changes; the checkout is mounted read-only, so dist/ must be built first.
// Arguments go to `wdio run`, e.g. `--spec test/e2e/specs/load.e2e.mjs`.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { REPO } from "./lib/cli.mjs";

const DOCKER_DIR = join(REPO, "test", "e2e", "docker");
const CONTEXT_FILES = [
    ...["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml"].map((f) => join(REPO, f)),
    join(DOCKER_DIR, "Dockerfile"),
    join(DOCKER_DIR, "entry.sh"),
];
/** Downloaded Obsidian versions, kept between runs. */
const CACHE_VOLUME = "hoard-smoke-obsidian-cache";

const docker = (args, stdio = "inherit") => spawnSync("docker", args, { stdio });

function imageTag() {
    const hash = createHash("sha256");
    for (const f of CONTEXT_FILES) hash.update(readFileSync(f));
    return `hoard-smoke:${hash.digest("hex").slice(0, 12)}`;
}

function buildImage(tag) {
    const context = join(REPO, "node_modules", ".cache", "hoard-wdio", "docker-context");
    rmSync(context, { recursive: true, force: true });
    mkdirSync(context, { recursive: true });
    for (const f of CONTEXT_FILES) cpSync(f, join(context, basename(f)));
    console.log(`Building ${tag} (once per lockfile) ...`);
    if (docker(["build", "--quiet", "--tag", tag, context]).status !== 0) throw new Error("docker build failed");
    removeOlderImages(tag);
}

/** Every lockfile or package.json state has its own image; the ones before `tag` are dropped (one in use stays). */
function removeOlderImages(tag) {
    const list = spawnSync("docker", ["images", "hoard-smoke", "--format", "{{.Repository}}:{{.Tag}}"], { encoding: "utf8" });
    const older = (list.stdout ?? "").split("\n").filter((t) => t.startsWith("hoard-smoke:") && t !== tag);
    if (older.length > 0) docker(["rmi", ...older], "ignore");
}

try {
    execFileSync("docker", ["info"], { stdio: "ignore" });
} catch {
    console.error("Docker is not running. Start it, or run `pnpm smoke:native` (opens Obsidian windows on this desktop).");
    process.exit(1);
}
if (!existsSync(join(REPO, "dist", "main.js"))) {
    console.error("dist/main.js is missing: run `pnpm build` first.");
    process.exit(1);
}
const tag = imageTag();
if (docker(["image", "inspect", tag], "ignore").status !== 0) buildImage(tag);
// absolute: Docker reads a relative path as the name of a volume, and the screenshots would end up there
const out = resolve(process.env.SMOKE_OUT ?? join(tmpdir(), "hoard-wdio"));
mkdirSync(out, { recursive: true });
const run = docker([
    "run",
    "--rm",
    "--init", // xvfb-run waits for a signal that never reaches it as PID 1
    "--shm-size=1g",
    "--volume",
    `${REPO}:/src:ro`,
    "--volume",
    `${out}:/out`,
    "--volume",
    `${CACHE_VOLUME}:/cache`,
    "--env",
    `WDIO_MAX_INSTANCES=${process.env.WDIO_MAX_INSTANCES ?? 4}`,
    tag,
    ...process.argv.slice(2),
]);
console.log(`screenshots: ${out}`);
process.exit(run.status ?? 1);
