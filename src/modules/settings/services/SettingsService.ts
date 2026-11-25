import type { DeepReadonly } from "../../../shared/domain/deepReadonly";
import { ChangeListeners } from "../../../shared/services/changeListeners";
import type { SharedConfigStore } from "../../../shared/storage/SharedConfigStore";
import { changedKeys } from "../../../shared/util/changedKeys";
import type { HoardSettings } from "../domain/model";
import { validateSettings } from "../domain/validate";

/** Quiet period before a debounced change (a slider being dragged) is saved. */
const SAVE_DELAY_MS = 500;

/** Read access to the settings; a consumer narrows `S` to the slice it reads. */
export interface SettingsRead<S = DeepReadonly<HoardSettings>> {
    get(): S;
    /** Called after every change, own or synced in; the returned function unsubscribes. */
    onChange(cb: () => void): () => void;
}

export interface SettingsWrite {
    /**
     * Mutates the settings, tells listeners at once and saves the changed values into the base.
     * With `debounce`, the save waits until no further change came for 500 ms.
     */
    update(mutate: (s: HoardSettings) => void, opts?: { debounce?: boolean }): Promise<void>;
    /** Saves a pending debounced change now (plugin unload); nothing when none is pending. */
    flush(): Promise<void>;
}

export type ConfigStore = Pick<SharedConfigStore, "load" | "get" | "diff" | "update" | "onChange">;

/** Holds the effective settings: the `hoard:` block of the base, broken or missing values replaced by defaults. */
export class SettingsService implements SettingsRead, SettingsWrite {
    private current: HoardSettings = validateSettings({});
    private readonly listeners = new ChangeListeners();
    private saveTimer: number | null = null;

    constructor(private readonly store: ConfigStore) {
        store.onChange(() => this.apply());
    }

    /** (Re)reads the base, e.g. at start or after a synced base was adopted. */
    async load(): Promise<void> {
        await this.store.load();
        this.apply();
    }

    get(): DeepReadonly<HoardSettings> {
        return this.current;
    }

    onChange(cb: () => void): () => void {
        this.listeners.add(cb);
        return () => this.listeners.remove(cb);
    }

    async update(mutate: (s: HoardSettings) => void, opts: { debounce?: boolean } = {}): Promise<void> {
        mutate(this.current);
        this.listeners.emit();
        if (opts.debounce) {
            this.schedule();
            return;
        }
        // this save covers anything still pending
        this.cancelPending();
        await this.save();
    }

    async flush(): Promise<void> {
        if (this.saveTimer === null) return;
        this.cancelPending();
        await this.save();
    }

    private apply(): void {
        this.current = validateSettings(this.store.get().settings);
        this.listeners.emit();
    }

    /** Writes the values that differ from what the base already yields; nothing at all when none does. */
    private async save(): Promise<void> {
        const stored: Record<string, unknown> = { ...validateSettings(this.store.get().settings) };
        const next: Record<string, unknown> = { ...this.current };
        const changed = Object.fromEntries(changedKeys(stored, next).map((k) => [k, next[k]]));
        await this.store.update(this.store.diff(changed));
    }

    private schedule(): void {
        this.cancelPending();
        this.saveTimer = window.setTimeout(() => {
            this.saveTimer = null;
            this.save().catch((e: unknown) => console.error("[Hoard] could not save settings", e));
        }, SAVE_DELAY_MS);
    }

    private cancelPending(): void {
        if (this.saveTimer === null) return;
        window.clearTimeout(this.saveTimer);
        this.saveTimer = null;
    }
}
