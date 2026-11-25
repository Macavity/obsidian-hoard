/** What a pasted link or id points at. Read by pattern only, no request is made. */
export type TitleLink =
    | { kind: "imdb"; imdbId: string }
    | { kind: "tmdb"; media: "movie" | "series"; tmdbId: number }
    | { kind: "mal"; malId: number }
    | { kind: "anilist"; anilistId: number };

/** Links are found anywhere in the text; a bare IMDb id only as the whole text. */
const IMDB_LINK = /imdb\.com\/(?:[a-z]{2}\/)?title\/(tt\d+)/i;
const IMDB_ID = /^(tt\d+)$/i;
const TMDB_LINK = /themoviedb\.org\/(movie|tv)\/(\d+)/i;
const MAL_LINK = /myanimelist\.net\/anime\/(\d+)/i;
const ANILIST_LINK = /anilist\.co\/anime\/(\d+)/i;

function imdbLink(text: string): TitleLink | null {
    const id = (IMDB_LINK.exec(text) ?? IMDB_ID.exec(text))?.[1];
    return id ? { kind: "imdb", imdbId: id.toLowerCase() } : null;
}

function tmdbLink(text: string): TitleLink | null {
    const match = TMDB_LINK.exec(text);
    if (!match?.[1] || !match[2]) return null;
    return { kind: "tmdb", media: match[1].toLowerCase() === "movie" ? "movie" : "series", tmdbId: Number(match[2]) };
}

function malLink(text: string): TitleLink | null {
    const id = MAL_LINK.exec(text)?.[1];
    return id ? { kind: "mal", malId: Number(id) } : null;
}

function anilistLink(text: string): TitleLink | null {
    const id = ANILIST_LINK.exec(text)?.[1];
    return id ? { kind: "anilist", anilistId: Number(id) } : null;
}

const READERS = [imdbLink, tmdbLink, malLink, anilistLink];

/** The IMDb, TMDB, MyAnimeList or AniList title the text points at; null for anything else. */
export function parseTitleLink(text: string): TitleLink | null {
    const input = text.trim();
    for (const read of READERS) {
        const link = read(input);
        if (link) return link;
    }
    return null;
}
