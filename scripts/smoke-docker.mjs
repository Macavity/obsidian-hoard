// Runs the smoke specs in a Linux container on a virtual display: no window, no focus change, nothing shared with the
// user's own Obsidian, and as many runs side by side as wanted. The image holds the dependencies and is rebuilt when the
// lockfile or the Dockerfile changes; the checkout is mounted read-only, so dist/ must be built first.
// Arguments go to `wdio run`, e.g. `--spec test/e2e/specs/load.e2e.mjs`.
// SMOKE_DOCKER_CONTEXT picks the Docker context; without it, a stopped daemon falls back to the context `colima` if
// there is one (a small runtime of its own, e.g. on the internal disk when Docker Desktop keeps its data elsewhere).
// SMOKE_CACHE_DIR mounts that host directory as the Obsidian download cache instead of a named volume (CI caches it).
import { spawnSync } from "node:child_process";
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

/** Context fallback when the current one does not answer and SMOKE_DOCKER_CONTEXT is not set. */
const FALLBACK_CONTEXT = "colima";

let contextArgs = process.env.SMOKE_DOCKER_CONTEXT ? ["--context", process.env.SMOKE_DOCKER_CONTEXT] : [];
const docker = (args, stdio = "inherit") => spawnSync("docker", [...contextArgs, ...args], { stdio, encoding: "utf8" });
const daemonAnswers = () => docker(["info"], "ignore").status === 0;

function connect() {
    if (daemonAnswers()) return true;
    if (contextArgs.length > 0) return false;
    if (spawnSync("docker", ["context", "inspect", FALLBACK_CONTEXT], { stdio: "ignore" }).status !== 0) return false;
    contextArgs = ["--context", FALLBACK_CONTEXT];
    if (!daemonAnswers()) return false;
    console.log(`Docker is not running; using the context "${FALLBACK_CONTEXT}".`);
    return true;
}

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
    const list = docker(["images", "hoard-smoke", "--format", "{{.Repository}}:{{.Tag}}"], "pipe");
    const older = (list.stdout ?? "").split("\n").filter((t) => t.startsWith("hoard-smoke:") && t !== tag);
    if (older.length > 0) docker(["rmi", ...older], "ignore");
}

if (!connect()) {
    console.error(
        "Docker is not running. Start it (or `colima start`), or run `pnpm smoke:native` (opens Obsidian windows on this desktop).",
    );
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
const cache = process.env.SMOKE_CACHE_DIR ? resolve(process.env.SMOKE_CACHE_DIR) : CACHE_VOLUME;
if (process.env.SMOKE_CACHE_DIR) mkdirSync(cache, { recursive: true });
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
    `${cache}:/cache`,
    "--env",
    `WDIO_MAX_INSTANCES=${process.env.WDIO_MAX_INSTANCES ?? 4}`,
    tag,
    ...process.argv.slice(2),
]);
console.log(`screenshots: ${out}`);
process.exit(run.status ?? 1);
