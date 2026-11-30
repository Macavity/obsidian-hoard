const books = {
    add: "Add book",
    empty: "No books match your filters",
    emptyList: "No books match your filters.",
    search: {
        placeholder: "Search titles, authors, categories…",
    },
    searchHelp: {
        searches: "The books search",
    },
    rows: {
        hint: 'Reorder the sections or switch them off. "By status" and "By category" group the books; only one of them can be on at a time, and with both off the books show as one flat grid.',
    },
    shelves: {
        favorites: "Favorites",
        recentlyAdded: "Recently added",
        recentlyRead: "Recently read",
        recentlyReleased: "Recently published",
        byStatus: "By status",
        byCategory: "By category",
        allTitles: "All books",
    },
    shelfEmpty: {
        favorites: "No favorites yet; mark a book as favorite to see it here.",
        recentlyAdded: "Nothing here yet; added books will show up in this row.",
        recentlyRead: "Nothing read yet; pages you read or books you complete will show up here.",
        recentlyReleased: "No published books yet; books with a past publication date show up here.",
        byStatus: "No books yet; added books are grouped by status here.",
        byCategory: "No books yet; added books are grouped by category here.",
        allTitles: "No books yet; added books show up here.",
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
        publisher: "Publisher: {name}",
        stat: {
            percent: "{percent}%",
        },
        pages: {
            label: "Pages read",
            minus: "One page back",
            plus: "One page read",
            total: "Total pages",
            totalHint: "0 or empty means unknown",
        },
    },
    form: {
        author: "Author",
        authorPlaceholder: "Add an author",
        totalPages: "Total pages",
        pagesRead: "Pages read",
        isbn: "ISBN",
        isbnInvalid: "Not a valid ISBN",
        openLibraryId: "Open Library ID",
        openLibraryIdInvalid: "Not a valid Open Library work id (OL…W)",
        totalsLocked: "Keep the page total as it is",
        totalsLockedHelp: "Sources no longer change the page total, also while it is 0. Set by itself when you start below the source or lower the total.",
        totalsLock: {
            locked: "Page total kept as it is: sources do not change it. Click to let sources update it.",
            unlocked: "Sources may update the page total. Click to keep it as it is.",
        },
    },
    card: {
        pages: "p. {read}/{total}",
        pagesRead: "p. {read}",
        refreshCover: "Refresh cover",
    },
    addSources: {
        skipped: "No results from {sources}; these come from the other sources.",
        link: {
            edition: "Paste the link of the work (…/works/…), not of an edition.",
        },
    },
    source: {
        openLibrary: "Open Library",
    },
    sources: {
        heading: "Sources",
        none: "No source id: this book is tracked by hand.",
        refresh: "Refresh source data",
        open: "Open {name}",
    },
    refresh: {
        done: "Source data updated.",
        coverFound: "Cover updated.",
        coverNotFound: "No cover found for this book.",
        noid: "This book has no ISBN or Open Library id to look it up with.",
        notFound: "Open Library knows nothing about this book.",
        unsaved: "The note could not be saved.",
    },
} as const;

export default books;
