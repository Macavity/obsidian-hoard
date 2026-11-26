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
        sources: "Sources",
        maintenance: "Maintenance",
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
    sources: {
        tmdb: "Read access token (v4). First in line for search, seasons, posters, cast, director and trailer. Studios and collections come from TMDB only.",
        omdb: "Adds the IMDb rating with its number of votes and the Rotten Tomatoes score.",
        cinemeta: "Needs no key. Fills search, seasons, posters, cast, director, trailer and the IMDb rating where TMDB has nothing.",
        tenraiEndpoint: {
            name: "Tenrai endpoint",
            desc: "Anime data from MyAnimeList, through any API in the Jikan v4 schema. Leave empty for Tenrai. Only https addresses without a login are used.",
        },
        tenraiKey: "Tenrai key",
        tenraiKeyDesc: "Optional. Sent as a bearer token to your own endpoint only, never to Tenrai.",
        test: "Test",
        notStored: "Hoard could not store the key on this device. It works until Obsidian closes.",
        status: {
            noKey: "No key",
            keySet: "Key set · not tested",
            notTested: "Not tested",
            checking: "Checking…",
            working: "Working",
            defaultEndpoint: "Using Tenrai (default)",
            customEndpoint: "Custom endpoint",
            invalidEndpoint: "Invalid address, using Tenrai",
        },
        refreshAll: {
            name: "Refresh all titles",
            desc: "Fetch the source data of every title again.",
            button: "Refresh",
            confirmTitle: "Refresh all titles",
            confirm: {
                one: "Ask the sources about {count} title with a source id, one after the other? This can take a while.",
                other: "Ask the sources about {count} titles with a source id, one after the other? This can take a while.",
            },
            confirmSkipped: "{skipped} without a source id will be skipped.",
        },
    },
    maintenance: {
        rewrite: {
            name: "Rewrite all note properties",
            desc: "Writes the Hoard properties of every note again from what Hoard reads, including the ones Bases uses, and adds those older notes lack. Values Hoard cannot read, your own properties, the note text and Date Modified stay as they are.",
            button: "Rewrite properties",
            confirmTitle: "Rewrite all note properties",
            confirm: {
                one: "Rewrite the properties of {count} note? Values Hoard cannot read, your own properties and the note text stay as they are.",
                other: "Rewrite the properties of {count} notes? Values Hoard cannot read, your own properties and the note text stay as they are.",
            },
        },
    },
} as const;

export default settings;
