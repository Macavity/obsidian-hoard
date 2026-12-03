export type AddKind = "anime" | "series" | "movie" | "comic" | "book";

/** One search hit: what the dialog shows, and the owner's own `payload` its form starts from. */
export interface AddHit<P> {
    kind: AddKind;
    title: string;
    meta: string;
    thumbUrl?: string;
    /** True when the library already holds this hit. */
    inLibrary: boolean;
    /** Opaque to the dialog; only the creator of the same owner reads it. */
    payload: P;
}

/** `id` is the id of the entry that was created. */
export interface AddDone {
    kind: AddKind;
    id: string;
}

/** What a search found, and a word about it when a source was skipped (shown under the results). */
export interface AddSearch<P> {
    hits: AddHit<P>[];
    note?: string;
}

export interface AddFormContext {
    kind: AddKind;
    /** The trimmed text of the search field. */
    query: string;
    back(): void;
    /** Closes the dialog and reports the new entry. */
    done(result: AddDone): void;
}

export interface AddFormHandle {
    destroy(): void;
}

/** The search side of an owner: what it finds per kind, and the links it knows. */
export interface AddFinder<P> {
    readonly kinds: readonly AddKind[];
    search(kind: AddKind, query: string): Promise<AddSearch<P>>;
    /**
     * Null means the text is not this owner's link. A link it owns that cannot be resolved answers
     * `{ message }`, which the dialog shows instead of searching the link text. Runs on every query, so it
     * must return null quickly and without network access for text that is not a link it owns.
     */
    resolveUrl?(text: string): Promise<AddHit<P> | { message: string } | null>;
}

/** The form side of an owner: the form that saves a found hit, and the one for an entry by hand. */
export interface AddCreator<P> {
    hitForm(host: HTMLElement, hit: AddHit<P>, ctx: AddFormContext): AddFormHandle;
    handForm(host: HTMLElement, ctx: AddFormContext): AddFormHandle;
}

/** A hit as the dialog holds it: what it shows, and `open` for the form of that very hit. */
export interface ShownHit {
    kind: AddKind;
    title: string;
    meta: string;
    thumbUrl?: string;
    inLibrary: boolean;
    open(host: HTMLElement, ctx: AddFormContext): AddFormHandle;
}

export interface ShownSearch {
    hits: ShownHit[];
    note?: string;
}

/** A finder and its creator paired, with the payload hidden; all the dialog knows of an owner. */
export interface AddOwner {
    readonly kinds: readonly AddKind[];
    search(kind: AddKind, query: string): Promise<ShownSearch>;
    resolveUrl?(text: string): Promise<ShownHit | { message: string } | null>;
    handForm(host: HTMLElement, ctx: AddFormContext): AddFormHandle;
}

/** Pairs a finder with its creator: each hit closes over its payload, so the dialog never sees `P`. */
export function addOwner<P>(finder: AddFinder<P>, creator: AddCreator<P>): AddOwner {
    const shown = (hit: AddHit<P>): ShownHit => ({
        kind: hit.kind,
        title: hit.title,
        meta: hit.meta,
        ...(hit.thumbUrl !== undefined ? { thumbUrl: hit.thumbUrl } : {}),
        inLibrary: hit.inLibrary,
        open: (host, ctx) => creator.hitForm(host, hit, ctx),
    });
    const owner: AddOwner = {
        kinds: finder.kinds,
        search: async (kind, query) => {
            const answer = await finder.search(kind, query);
            return { hits: answer.hits.map(shown), ...(answer.note !== undefined ? { note: answer.note } : {}) };
        },
        handForm: (host, ctx) => creator.handForm(host, ctx),
    };
    const resolve = finder.resolveUrl?.bind(finder);
    if (!resolve) return owner;
    return {
        ...owner,
        resolveUrl: async (text) => {
            const answer = await resolve(text);
            if (!answer || "message" in answer) return answer;
            return shown(answer);
        },
    };
}

export interface AddWizardOptions {
    query?: string;
    /** The section that goes on top; the open tab picks it. */
    first?: AddKind;
    onAdded?(done: AddDone): void;
}
