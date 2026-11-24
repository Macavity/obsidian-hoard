/** A note's properties as read from or written to its YAML block. */
export type Fm = Record<string, unknown>;

/** YAML parser and printer; src/app passes Obsidian's `parseYaml` / `stringifyYaml`. */
export interface YamlIO {
    parse(src: string): unknown;
    stringify(obj: unknown): string;
}

/** The `hoard:` block of Hoard.base. */
export interface SharedConfig {
    version: number;
    settings: Record<string, unknown>;
}

/**
 * Something the storage layer wants the user to know; the UI layer owns the text.
 * - `invalid-yaml`: a note's properties could not be parsed, nothing was written (detail: note name)
 * - `target-exists`: a rename target is taken, the note kept its name (detail: target path)
 * - `edit-lost`: an edit could not be saved (detail: entry id)
 * - `config-unreadable`: the `hoard:` block is unreadable, settings were not saved (detail: file name)
 * - `note-missing`: the note of an entry is gone (detail: entry id)
 */
export type StorageNotice = 'invalid-yaml' | 'target-exists' | 'edit-lost' | 'config-unreadable' | 'note-missing';

export type Notify = (code: StorageNotice, detail?: string) => void;
