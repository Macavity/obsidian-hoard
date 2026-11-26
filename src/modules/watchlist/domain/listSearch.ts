import { yearOf, type SearchFieldSpec } from "../../../shared/listing/search";
import type { WatchEntry } from "./model";

/** The names an entry shows, as the search sees them. */
export interface EntryCredits {
    director: string[];
    cast: string[];
    studio: string[];
}

/** The fields the watchlist search covers; also the field list of the help dialog. `credits` gives the names shown. */
export function searchFields(credits: (e: WatchEntry) => EntryCredits): SearchFieldSpec<WatchEntry>[] {
    return [
        { name: "title", label: "Title", weight: 0.6, text: (e) => [e.name] },
        { name: "director", label: "Director", weight: 0.2, aliases: ["dir"], text: (e) => credits(e).director },
        { name: "studio", label: "Studio", weight: 0.1, text: (e) => credits(e).studio },
        { name: "cast", label: "Cast", weight: 0.1, aliases: ["actor"], text: (e) => credits(e).cast },
        {
            name: "year",
            label: "Year",
            weight: 0.05,
            text: (e) => {
                const year = yearOf(e.releaseDate);
                return year === null ? [] : [String(year)];
            },
            number: (e) => yearOf(e.releaseDate),
        },
        { name: "rating", label: "Rating", number: (e) => (e.rating > 0 ? e.rating : null) },
    ];
}

/** The query a click on a name sets, e.g. `director:"Michael Mann"`; a quote inside the name would end the phrase, so it is dropped. */
export function creditQuery(kind: "director" | "cast" | "studio", name: string): string {
    return `${kind}:"${name.replaceAll('"', "")}"`;
}
