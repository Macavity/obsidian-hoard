import { SOURCE_KINDS, type SourceKind } from "../../../shared/api/comicTypes";

/** The default category of each source kind: the category of the same name. */
export const DEFAULT_KIND_MAP: Readonly<Record<SourceKind, string>> = Object.fromEntries(SOURCE_KINDS.map((kind) => [kind, kind])) as Record<SourceKind, string>;

/** The category a source kind brings to a new comic, from the user's mapping; none for no kind or an empty mapping. */
export function categoryForKind(kind: SourceKind | "", mapping: Readonly<Record<SourceKind, string>>): string[] {
    const category = kind ? mapping[kind].trim() : "";
    return category ? [category] : [];
}
