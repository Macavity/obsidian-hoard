// Keys are the stored values (never change them); values are the English display text.
const labels = {
    status: {
        Watching: "Watching",
        "Plan to watch": "Plan to watch",
        Completed: "Completed",
        "To be released": "To be released",
        Dropped: "Dropped",
    },
    comicStatus: {
        Reading: "Reading",
        "Plan to read": "Plan to read",
        Completed: "Completed",
        "To be released": "To be released",
        Dropped: "Dropped",
    },
    type: {
        Movie: "Movie",
        Series: "Series",
        Anime: "Anime",
        Comics: "Comics",
        Books: "Books",
    },
    priority: {
        Low: "Low",
        Medium: "Medium",
        High: "High",
    },
    platform: {
        "Physical media": "Physical media",
        Print: "Print",
    },
} as const;

export default labels;
