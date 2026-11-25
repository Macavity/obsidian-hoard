/** Drops keys whose value is undefined, so an optional field is absent instead of present-and-undefined. */
export function defined<T extends object>(o: T): { [K in keyof T]?: Exclude<T[K], undefined> };
export function defined(o: object): object {
    return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
}
