/** What a pasted comic link points at. Read by pattern only, no request is made. */
export type ComicLink = { source: "mal" | "anilist" | "comicvine"; id: number } | { source: "wikidata"; id: string };

type NumberedSource = Exclude<ComicLink["source"], "wikidata">;

/** Links are found anywhere in the text. A Comic Vine series is a "volume", id prefix 4050. */
const NUMBERED: readonly (readonly [NumberedSource, RegExp])[] = [
    ["mal", /myanimelist\.net\/manga\/(\d+)/i],
    ["anilist", /anilist\.co\/manga\/(\d+)/i],
    ["comicvine", /comicvine\.gamespot\.com\/(?:[^\s/]+\/)?4050-(\d+)/i],
];
const WIKIDATA_LINK = /wikidata\.org\/(?:wiki|entity)\/(Q\d+)/i;

/** The MyAnimeList or AniList manga, Comic Vine series or Wikidata item the text points at; null for anything else. */
export function parseComicLink(text: string): ComicLink | null {
    for (const [source, pattern] of NUMBERED) {
        const id = pattern.exec(text)?.[1];
        if (id) return { source, id: Number(id) };
    }
    const item = WIKIDATA_LINK.exec(text)?.[1];
    return item ? { source: "wikidata", id: item.toUpperCase() } : null;
}
