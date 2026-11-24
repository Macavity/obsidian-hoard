/** A copy of the object without `key`: absent, not present-and-undefined. Keeps the baseline symbol like a spread. */
export function omit<T extends object, K extends keyof T>(o: T, key: K): T extends unknown ? Omit<T, K> : never;
export function omit(o: object, key: PropertyKey): object {
    const rest = { ...o };
    Reflect.deleteProperty(rest, key);
    return rest;
}
