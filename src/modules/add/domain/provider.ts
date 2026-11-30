export type AddKind = "anime" | "series" | "movie" | "comic" | "book";

/** One search hit, already mapped to what the dialog shows. */
export interface AddHit {
    kind: AddKind;
    id: string;
    title: string;
    meta: string;
    thumbUrl?: string;
    /** True when the library already holds this hit. */
    inLibrary: boolean;
}

/** `id` is the id of the entry that was created. */
export interface AddDone {
    kind: AddKind;
    id: string;
}

/** What a search found, and a word about it when a source was skipped (shown under the results). */
export interface AddSearch {
    hits: AddHit[];
    note?: string;
}

export interface AddFormContext {
    kind: AddKind;
    /** The picked hit; null for an entry made by hand. */
    hit: AddHit | null;
    /** The trimmed text of the search field. */
    query: string;
    back(): void;
    /** Closes the dialog and reports the new entry. */
    done(result: AddDone): void;
}

export interface AddFormHandle {
    destroy(): void;
}

/** What an owner offers the add dialog: a search per kind and the form that saves an entry. */
export interface AddProvider {
    readonly kinds: readonly AddKind[];
    search(kind: AddKind, query: string): Promise<AddSearch>;
    /** `ctx.hit` is null for an entry made by hand. */
    renderForm(host: HTMLElement, ctx: AddFormContext): AddFormHandle;
    /**
     * Null means the text is not this provider's link. A link it owns that cannot be resolved answers
     * `{ message }`, which the dialog shows instead of searching the link text. Runs on every query, so it
     * must return null quickly and without network access for text that is not a link it owns.
     */
    resolveUrl?(text: string): Promise<AddHit | { message: string } | null>;
}

export interface AddWizardOptions {
    query?: string;
    /** The section that goes on top; the open tab picks it. */
    first?: AddKind;
    onAdded?(done: AddDone): void;
}
