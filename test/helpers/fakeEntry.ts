// An owner-free entry for the tests of shared list logic; it has the shape of the entry base contract.
const DEFAULTS = {
    id: "Test/x",
    name: "x",
    status: "",
    rating: 0,
    dateStarted: "",
    dateFinished: "",
    dateAdded: "",
    dateModified: "",
    releaseDate: "",
    url: "",
    cover: "",
    category: [] as string[],
    platform: [] as string[],
    favorite: false,
    dateFavorited: "",
};

export type FakeEntry = typeof DEFAULTS;

/** Every field with a plain default, `part` on top. */
export function fakeEntry(part: Partial<FakeEntry> = {}): FakeEntry {
    return { ...DEFAULTS, category: [], platform: [], ...part };
}
