const settings = {
    heading: {
        progress: "Progress and ratings",
        display: "Display",
        statusColors: "Status colors",
        typeColors: "Type colors",
        priorities: "Priorities",
        ratingTiers: "Rating tiers",
        seasonColors: "Season colors",
        folders: "Folders",
    },
    autoComplete: {
        name: "Auto-complete on last episode",
        desc: "Mark a title as completed when all its episodes are watched.",
    },
    finishDate: {
        name: "Set finish date automatically",
        desc: "Record today's date as the finish date when a title is completed.",
    },
    numbering: {
        name: "Episode numbering",
        desc: "Absolute: episodes numbered 1 to n across all seasons. Per season: each season restarts from 1 (display only, the notes are unchanged).",
        absolute: "Absolute",
        perSeason: "Per season",
    },
    halfStar: {
        name: "Half-star ratings",
        desc: "Allow half-star (0.5) steps when rating a title. Existing ratings are never changed.",
    },
    dateFormat: {
        name: "Date format",
        desc: "How dates are shown and typed everywhere in the plugin. Notes always store dates as YYYY-MM-DD, so switching is safe at any time.",
        european: "European: {date}",
        american: "American: {date}",
        iso: "ISO: {date}",
    },
    cardSize: {
        desktop: "Card size on desktop",
        phone: "Card size on phone",
        value: "{label} · {px} px",
        smallest: "Smallest",
        smaller: "Smaller",
        small: "Small",
        default: "Default",
        large: "Large",
        larger: "Larger",
        largest: "Largest",
    },
    cardText: {
        name: "Card text",
        desc: "Where the poster cards show name, type and year.",
        under: "Under the poster",
        inside: "Inside the poster",
    },
    coloredBadges: {
        name: "Colored type badges",
        desc: "Show the type badge on cards and in the detail view as a pill in the type color. Off: plain text.",
    },
    autoCreateFolders: {
        name: "Auto-create folders",
        desc: "Create the root folder and the Movie, Series and Anime folders on start when they are missing. Off: a folder appears with its first entry.",
    },
    priority: {
        add: "Add priority",
        addDesc: "Name and color of a new priority.",
        placeholder: "Name",
        button: "Add",
        exists: '"{name}" already exists.',
        keepOne: "Keep at least one priority.",
    },
    rating: {
        tier: { one: "{count} star", other: "{count} stars" },
    },
    season: {
        name: "Season {number}",
        add: "Add color",
        keepOne: "Keep at least one season color.",
    },
} as const;

export default settings;
