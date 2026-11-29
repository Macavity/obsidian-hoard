// Runs the smoke specs in a Linux container on a virtual display: no window, no focus change, nothing shared with the
// user's own Obsidian, and as many runs side by side as wanted. The image holds the dependencies and is rebuilt when the
// lockfile or the Dockerfile changes; the checkout is mounted read-only, so dist/ must be built first.
// Arguments go to `wdio run`, e.g. `--spec test/e2e/specs/load.e2e.mjs`.
// SMOKE_DOCKER_CONTEXT picks the Docker context; without it, the context `colima` is used whenever it exists, whatever
// context is active, so the smoke never lands in a Docker Desktop kept for other work. Without either (e.g. on the CI
// runner), the active context is used.
// SMOKE_CACHE_DIR mounts that host directory as the Obsidian download cache instead of a named volume (CI caches it).
// SMOKE_OUT is where the screenshots land; by default inside the checkout, since Colima shares only the home directory
// with its VM and a path under the OS tmpdir would end up inside the VM instead.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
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

/** Preferred context when SMOKE_DOCKER_CONTEXT is not set and it exists. */
const PREFERRED_CONTEXT = "colima";

const contextExists = (name) => spawnSync("docker", ["context", "inspect", name], { stdio: "ignore" }).status === 0;
const context =
    process.env.SMOKE_DOCKER_CONTEXT || (contextExists(PREFERRED_CONTEXT) ? PREFERRED_CONTEXT : undefined);
const contextArgs = context ? ["--context", context] : [];
const docker = (args, stdio = "inherit") => spawnSync("docker", [...contextArgs, ...args], { stdio, encoding: "utf8" });
const daemonAnswers = () => docker(["info"], "ignore").status === 0;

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

if (!daemonAnswers()) {
    console.error(
        context === PREFERRED_CONTEXT
            ? "Colima is not running. Start it with `colima start --cpu 4 --memory 8`, then switch the active context back (`docker context use desktop-linux`), or run `pnpm smoke:native`."
            : `Docker${context ? ` (context "${context}")` : ""} is not running. Start Colima (\`colima start --cpu 4 --memory 8\`), or run \`pnpm smoke:native\` (opens Obsidian windows on this desktop).`,
    );
    process.exit(1);
}
if (context) console.log(`Using the Docker context "${context}".`);
if (!existsSync(join(REPO, "dist", "main.js"))) {
    console.error("dist/main.js is missing: run `pnpm build` first.");
    process.exit(1);
}
const tag = imageTag();
if (docker(["image", "inspect", tag], "ignore").status !== 0) buildImage(tag);
// absolute: Docker reads a relative path as the name of a volume, and the screenshots would end up there
const out = resolve(process.env.SMOKE_OUT ?? join(REPO, "node_modules", ".cache", "hoard-wdio", "screenshots"));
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
