export default {
    add: "Comic hinzufügen",
    empty: "Keine Comics passen zu deinen Filtern",
    emptyList: "Keine Comics passen zu deinen Filtern.",
    search: {
        placeholder: "Titel, Autor, Kategorie suchen…",
    },
    searchHelp: {
        searches: "Die Comics durchsuchen",
    },
    rows: {
        hint: "Ordne die Abschnitte neu oder schalte sie aus. „Nach Status“ und „Nach Kategorie“ gruppieren die Comics; nur einer davon kann an sein, und sind beide aus, stehen die Comics in einem einzigen Raster.",
    },
    shelves: {
        favorites: "Favoriten",
        recentlyAdded: "Zuletzt hinzugefügt",
        recentlyRead: "Zuletzt gelesen",
        recentlyReleased: "Zuletzt erschienen",
        byStatus: "Nach Status",
        byCategory: "Nach Kategorie",
        allTitles: "Alle Comics",
    },
    shelfEmpty: {
        favorites: "Noch keine Favoriten; markiere einen Comic als Favorit, damit er hier erscheint.",
        recentlyAdded: "Noch nichts hier; neu hinzugefügte Comics erscheinen in dieser Reihe.",
        recentlyRead: "Noch nichts gelesen; gelesene Kapitel und abgeschlossene Comics erscheinen hier.",
        recentlyReleased: "Noch keine erschienenen Comics; Comics mit vergangenem Erscheinungsdatum erscheinen hier.",
        byStatus: "Noch keine Comics; neue Comics werden hier nach Status gruppiert.",
        byCategory: "Noch keine Comics; neue Comics werden hier nach Kategorie gruppiert.",
        allTitles: "Noch keine Comics; neue Comics erscheinen hier.",
    },
    columns: {
        title: "Titel",
        author: "Autor",
        rating: "Bewertung",
        status: "Status",
    },
    sort: {
        keys: {
            dateAdded: "Hinzugefügt am",
            title: "Titel",
            author: "Autor",
            rating: "Bewertung",
            progress: "Fortschritt",
            status: "Status",
            started: "Begonnen",
            finished: "Beendet",
        },
    },
    card: {
        chapters: "Kap. {read}/{total}",
        chaptersRead: "Kap. {read}",
        volumes: "Bd. {read}/{total}",
    },
} as const;
