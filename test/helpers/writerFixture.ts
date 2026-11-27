// A fake vault with a reader and a writer on it, plus what writer tests look at: note text, properties, writes.
import { type Mock, vi } from "vitest";
import { parse, stringify } from "yaml";
import { createFakeApp } from "./fakeApp";

/** What the writer under test is built from; `ensureBase` resolves unless a test makes it fail. */
export interface WriterDeps {
    fake: ReturnType<typeof createFakeApp>;
    notify: Mock<(code: string, detail?: string) => void>;
    ensureBase: Mock<() => Promise<void>>;
}

/** A note with a properties block and an optional body. */
export function stringifyNote(props: Record<string, unknown>, body = ""): string {
    return `---\n${stringify(props)}---\n${body}`;
}

/** Builds reader and writer on a fresh fake vault and starts both. */
export function writerFixture<E, R extends { start(): void; get(id: string): E | undefined }, W extends { start(): void }>(
    files: Record<string, string>,
    build: (deps: WriterDeps) => { reader: R; writer: W },
) {
    const fake = createFakeApp(files);
    const notify = vi.fn<(code: string, detail?: string) => void>();
    const ensureBase = vi.fn<() => Promise<void>>(() => Promise.resolve());
    const { reader, writer } = build({ fake, notify, ensureBase });
    reader.start();
    writer.start();
    const get = (id: string): E => {
        const e = reader.get(id);
        if (!e) throw new Error(`no entry ${id}`);
        return e;
    };
    const text = (path: string): string => fake.files.get(path) ?? "";
    const props = (path: string): Record<string, unknown> => {
        const yaml = /^---\n([\s\S]*?)---/.exec(text(path))?.[1] ?? "";
        return parse(yaml) as Record<string, unknown>;
    };
    let modifies = 0;
    fake.app.vault.on("modify", () => { modifies++; });
    /** Lets the fake's queued vault events run. */
    const settle = async (): Promise<void> => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
    const modifyCount = async (): Promise<number> => { await settle(); return modifies; };
    return { fake, reader, writer, notify, ensureBase, get, text, props, modifyCount, settle };
}
