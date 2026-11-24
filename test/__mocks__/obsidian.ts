// Minimal stand-in for the `obsidian` runtime module; grows with the code under test.
export function getLanguage(): string {
    return "en";
}

export class Plugin {
    app: unknown = {};
    manifest: unknown = {};
}

/** Vault paths as Obsidian normalizes them: forward slashes, no doubled, leading or trailing slash. */
export function normalizePath(path: string): string {
    return path
        .replace(/\\/g, "/")
        .replace(/\/+/g, "/")
        .replace(/^\/|\/$/g, "");
}

export class TAbstractFile {
    path = "";
    name = "";
    parent: TFolder | null = null;
}

export class TFile extends TAbstractFile {
    basename = "";
    extension = "";
    stat = { ctime: 0, mtime: 0, size: 0 };
}

export class TFolder extends TAbstractFile {
    children: TAbstractFile[] = [];
}
