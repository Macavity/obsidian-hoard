import type enLabels from "../en/labels";
import type { DeepPartial } from "../index";

export default {
    status: {
        Watching: "Am Schauen",
        "Plan to watch": "Geplant",
        Completed: "Abgeschlossen",
        "To be released": "Noch nicht erschienen",
        Dropped: "Abgebrochen",
    },
    comicStatus: {
        Reading: "Am Lesen",
        "Plan to read": "Geplant",
        Completed: "Abgeschlossen",
        "To be released": "Noch nicht erschienen",
        Dropped: "Abgebrochen",
    },
    type: {
        Movie: "Film",
        Series: "Serie",
        Anime: "Anime",
        Comics: "Comics",
        Books: "Bücher",
    },
    priority: {
        Low: "Niedrig",
        Medium: "Mittel",
        High: "Hoch",
    },
    platform: {
        "Physical media": "Physische Medien",
        Print: "Gedruckt",
    },
} as const satisfies DeepPartial<typeof enLabels>;
