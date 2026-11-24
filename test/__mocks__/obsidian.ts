// Minimal stand-in for the `obsidian` runtime module; grows with the code under test.
export class Plugin {
    app: unknown = {};
    manifest: unknown = {};
}
