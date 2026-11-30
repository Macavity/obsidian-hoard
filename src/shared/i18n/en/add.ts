const add = {
    status: "Status",
    priority: "Priority",
    noPriority: "No priority",
    rating: "Rating",
    dateStarted: "Date started",
    submit: "Add to hoard",
    emptyName: "Please enter a title name.",
    typeMissing: "Please choose a type.",
    added: '"{name}" added to Hoard.',
    addAnyway: '"{name}" already exists. Add anyway?',
    seasons: "Seasons",
    inLibraryHint: "Already in your library",
    skipped: "{sources} did not answer; these results come from the next source.",
    link: {
        noTmdbKey: "This is a TMDB link. Add a TMDB key in the settings to open it.",
        notFound: "Nothing was found for this link.",
        failed: "The link could not be looked up. Try again later.",
    },
    wizard: {
        title: "Add a title",
        placeholder: "Search by title or paste a link",
        back: "Back",
        manualAs: "Add {kind} by hand",
        noMatches: "No matches.",
        inLibrary: "In library",
        kind: { anime: "Anime", series: "Series", movie: "Movies", comic: "Comics", book: "Books" },
        kindOne: { anime: "Anime", series: "Series", movie: "Movie", comic: "Comic", book: "Book" },
    },
} as const;

export default add;
