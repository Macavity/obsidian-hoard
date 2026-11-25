/** Recursively read-only view of `T`: no property assignment, no array mutation. */
export type DeepReadonly<T> = T extends (...args: never[]) => unknown
    ? T
    : T extends readonly (infer U)[]
        ? readonly DeepReadonly<U>[]
        : T extends object
            ? { readonly [K in keyof T]: DeepReadonly<T[K]> }
            : T;
