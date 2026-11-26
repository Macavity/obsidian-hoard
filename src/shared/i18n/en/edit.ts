const edit = {
    heading: "Edit: {title}",
    coverUrl: "Cover URL",
    coverHelp: "Stored in the note's properties.",
    trailerUrl: "Trailer URL",
    trailerHelp: "Leave blank to use the fetched trailer.",
    seasons: "Seasons",
    totalPreview: "Total episodes: {total}",
    totalPreviewSkip: "Total episodes: {total} · {skipped} to skip",
    formatHelp: 'Format: "Season name: N" (e.g. "Season 1: 12")',
    skipHelp: 'Skip episodes: add "(1,3,5-10)" after the count (e.g. "Season 1: 48 (33-37)")',
    dateHelp: 'Release date of a season: add "[YYYY-MM-DD]" at the end (e.g. "Season 3: 10 [2027-03-01]")',
    saveChanges: "Save changes",
    emptyName: "Title name cannot be empty.",
    updated: '"{name}" updated.',
    saveAnyway: '"{name}" already exists. Save anyway?',
} as const;

export default edit;
