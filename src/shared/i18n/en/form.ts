// Fields the edit form and the add form share.
const form = {
    title: "Title",
    titlePlaceholder: "Title name",
    type: "Type",
    chooseType: "Choose a type",
    episodes: "Episodes",
    runtime: "Duration (min)",
    externalLink: "External link",
    releaseDate: "Release date",
    category: "Category",
    categoryPlaceholder: "Add a category",
    platform: "Platform",
    platformEmptyHint: "Pick your platforms in the settings",
} as const;

export default form;
