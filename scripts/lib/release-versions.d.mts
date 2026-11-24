// Hand-written types for release-versions.mjs: keep in sync with its JSDoc signatures by hand.
type Files = { manifest: { version: string; minAppVersion: string }; versions: Record<string, string> };

export function isPrerelease(version: string): boolean;
export function compareVersions(a: string, b: string): number;
export function bumpFiles(input: { target: string } & Files): Files | null;
export function checkConsistency(input: { packageVersion: string } & Files): string[];
export function parseLsRemoteTags(text: string): string[];
export function decideRelease(input: {
    stable: string;
    latest: string;
    tags: readonly string[];
    ref: { type: "branch" | "tag"; name: string };
    event: "push" | "workflow_dispatch";
}): { kind: "stable" | "beta" | "none"; version: string | null; error?: string };
