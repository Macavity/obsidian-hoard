/** Why a move of the root folder did not happen, or stopped. */
export type RootMoveFailure = "invalid" | "same" | "inside-type-folder" | "target-occupied" | "target-is-file" | "failed";

/** The outcome of a move; `moved` names the folders that already went before a move stopped. */
export type RootMoveResult = { ok: true; root: string } | { ok: false; reason: RootMoveFailure; moved: string[] };

/** What the root folder row needs from the app. */
export interface RootActions {
    /** The current root; `''` is the vault root. */
    root(): string;
    /** The number of entry notes in the type folders, for the confirmation. */
    entryCount(): number;
    move(target: string): Promise<RootMoveResult>;
}
