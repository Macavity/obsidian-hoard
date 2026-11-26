const comics = {
    add: "Add comic",
    empty: "No comics match your filters",
    emptyList: "No comics match your filters.",
    search: {
        placeholder: "Search titles, authors, categories…",
    },
    searchHelp: {
        searches: "The comics search",
    },
    rows: {
        hint: 'Reorder the sections or switch them off. "By status" and "By category" group the comics; only one of them can be on at a time, and with both off the comics show as one flat grid.',
    },
    shelves: {
        favorites: "Favorites",
        recentlyAdded: "Recently added",
        recentlyRead: "Recently read",
        recentlyReleased: "Recently released",
        byStatus: "By status",
        byCategory: "By category",
        allTitles: "All comics",
    },
    shelfEmpty: {
        favorites: "No favorites yet; mark a comic as favorite to see it here.",
        recentlyAdded: "Nothing here yet; added comics will show up in this row.",
        recentlyRead: "Nothing read yet; chapters you read or comics you complete will show up here.",
        recentlyReleased: "No released comics yet; comics with a past release date show up here.",
        byStatus: "No comics yet; added comics are grouped by status here.",
        byCategory: "No comics yet; added comics are grouped by category here.",
        allTitles: "No comics yet; added comics show up here.",
    },
    columns: {
        title: "Title",
        author: "Author",
        rating: "Rating",
        status: "Status",
    },
    sort: {
        keys: {
            dateAdded: "Date added",
            title: "Title",
            author: "Author",
            rating: "Rating",
            progress: "Progress",
            status: "Status",
            started: "Started",
            finished: "Finished",
        },
    },
    detail: {
        dateFinished: "Finished",
        author: "by {names}",
        stat: {
            percent: "{percent}%",
        },
        chapters: {
            label: "Chapters read",
            minus: "One chapter back",
            plus: "One chapter read",
            total: "Total chapters",
            totalHint: "0 or empty means unknown",
        },
        volumes: {
            label: "Volumes",
            all: "All",
            none: "None",
            markAll: "Mark every released volume as read",
            clearAll: "Mark every volume as unread",
            edit: "Edit volumes",
            add: "Add volume",
            remove: "Remove volume {name}",
            name: "Name of volume {num}",
            releaseDate: "Release date of volume {num}",
            releases: "{name} (releases {date})",
        },
    },
    card: {
        chapters: "Ch. {read}/{total}",
        chaptersRead: "Ch. {read}",
        volumes: "Vol. {read}/{total}",
    },
} as const;

export default comics;
