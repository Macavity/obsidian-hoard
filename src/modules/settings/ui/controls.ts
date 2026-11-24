import type { DeepReadonly } from "../../../shared/domain/deepReadonly";
import type { HoardSettings } from "../domain/model";

export type View = DeepReadonly<HoardSettings>;
export type Mutate = (s: HoardSettings) => void;

/** How one control key reads its value from the settings and writes a new one. */
export interface Binding<V> {
    is(v: unknown): v is V;
    get(s: View): V | undefined;
    set(s: HoardSettings, v: V): void;
}

export const isBoolean = (v: unknown): v is boolean => typeof v === "boolean";
export const isString = (v: unknown): v is string => typeof v === "string";

/** A guard for one of a fixed set of string values, e.g. the options of a dropdown. */
export function isOneOf<T extends string>(values: readonly T[]): (v: unknown) => v is T {
    return (v: unknown): v is T => typeof v === "string" && (values as readonly string[]).includes(v);
}

/**
 * The control keys of one rendering of the settings tab: each key knows how to read its value and how to apply
 * a new one. A value of the wrong kind or an unknown key yields nothing to save.
 */
export class ControlBindings {
    private readonly map = new Map<string, Binding<unknown>>();

    bind<V>(key: string, binding: Binding<V>): string {
        this.map.set(key, binding);
        return key;
    }

    read(key: string, s: View): unknown {
        return this.map.get(key)?.get(s);
    }

    /** The change that writes `value` under `key`; null when the key is unknown or the value of the wrong kind. */
    mutation(key: string, value: unknown): Mutate | null {
        const b = this.map.get(key);
        if (!b?.is(value)) return null;
        return (s) => b.set(s, value);
    }
}
