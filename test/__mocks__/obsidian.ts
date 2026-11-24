// Minimal stand-in for the `obsidian` runtime module; grows with the code under test.
import { parse, stringify } from "yaml";

export function getLanguage(): string {
    return "en";
}

export function parseYaml(text: string): unknown {
    return parse(text);
}

export function stringifyYaml(obj: unknown): string {
    return stringify(obj);
}

/** Records every message shown, so tests can read what the user saw. */
export class Notice {
    static readonly shown: string[] = [];

    constructor(message: string) {
        Notice.shown.push(message);
    }
}

export class Plugin {
    app: unknown = {};
    manifest: unknown = {};
    /** Cleanups handed to `register`; Obsidian runs them on unload. */
    readonly cleanups: Array<() => void> = [];

    register(cb: () => void): void {
        this.cleanups.push(cb);
    }

    registerEvent(_ref: unknown): void {
        // events of the fake vault live as long as the test
    }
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
