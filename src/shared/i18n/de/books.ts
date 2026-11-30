export default {
    add: "Buch hinzufügen",
    empty: "Keine Bücher passen zu deinen Filtern",
    emptyList: "Keine Bücher passen zu deinen Filtern.",
    search: {
        placeholder: "Titel, Autor, Kategorie suchen…",
    },
    searchHelp: {
        searches: "Die Bücher durchsuchen",
    },
    rows: {
        hint: "Ordne die Abschnitte neu oder schalte sie aus. „Nach Status“ und „Nach Kategorie“ gruppieren die Bücher; nur einer davon kann an sein, und sind beide aus, stehen die Bücher in einem einzigen Raster.",
    },
    shelves: {
        favorites: "Favoriten",
        recentlyAdded: "Zuletzt hinzugefügt",
        recentlyRead: "Zuletzt gelesen",
        recentlyReleased: "Zuletzt erschienen",
        byStatus: "Nach Status",
        byCategory: "Nach Kategorie",
        allTitles: "Alle Bücher",
    },
    shelfEmpty: {
        favorites: "Noch keine Favoriten; markiere ein Buch als Favorit, damit es hier erscheint.",
        recentlyAdded: "Noch nichts hier; neu hinzugefügte Bücher erscheinen in dieser Reihe.",
        recentlyRead: "Noch nichts gelesen; gelesene Seiten und abgeschlossene Bücher erscheinen hier.",
        recentlyReleased: "Noch keine erschienenen Bücher; Bücher mit vergangenem Erscheinungsdatum erscheinen hier.",
        byStatus: "Noch keine Bücher; neue Bücher werden hier nach Status gruppiert.",
        byCategory: "Noch keine Bücher; neue Bücher werden hier nach Kategorie gruppiert.",
        allTitles: "Noch keine Bücher; neue Bücher erscheinen hier.",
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
    detail: {
        dateFinished: "Beendet",
        author: "von {names}",
        publisher: "Verlag: {name}",
        stat: {
            percent: "{percent} %",
        },
        pages: {
            label: "Gelesene Seiten",
            minus: "Eine Seite zurück",
            plus: "Eine Seite gelesen",
            total: "Seiten gesamt",
            totalHint: "0 oder leer heißt unbekannt",
        },
    },
    form: {
        author: "Autor",
        authorPlaceholder: "Autor hinzufügen",
        totalPages: "Seiten gesamt",
        pagesRead: "Gelesene Seiten",
        isbn: "ISBN",
        isbnInvalid: "Keine gültige ISBN",
        openLibraryId: "Open-Library-ID",
        openLibraryIdInvalid: "Keine gültige Open-Library-Werk-ID (OL…W)",
        totalsLocked: "Seitenzahl so behalten",
        totalsLockedHelp: "Quellen ändern die Seitenzahl nicht mehr, auch nicht solange sie 0 ist. Wird von selbst gesetzt, wenn du unter der Quelle startest oder die Zahl senkst.",
        totalsLock: {
            locked: "Seitenzahl bleibt, wie sie ist: Quellen ändern sie nicht. Klicken, damit Quellen sie aktualisieren.",
            unlocked: "Quellen dürfen die Seitenzahl aktualisieren. Klicken, um sie so zu behalten.",
        },
    },
    card: {
        pages: "S. {read}/{total}",
        pagesRead: "S. {read}",
        refreshCover: "Cover auffrischen",
    },
    addSources: {
        skipped: "Keine Treffer von {sources}; diese hier kommen von den anderen Quellen.",
        link: {
            edition: "Füge den Link des Werks (…/works/…) ein, nicht den einer Ausgabe.",
        },
    },
    source: {
        openLibrary: "Open Library",
    },
    sources: {
        heading: "Quellen",
        none: "Keine Quell-ID: Dieses Buch wird von Hand geführt.",
        refresh: "Quelldaten auffrischen",
        open: "{name} öffnen",
    },
    refresh: {
        done: "Quelldaten aktualisiert.",
        coverFound: "Cover aktualisiert.",
        coverNotFound: "Für dieses Buch gibt es kein Cover.",
        noid: "Dieses Buch hat weder eine ISBN noch eine Open-Library-ID zum Nachschlagen.",
        notFound: "Open Library kennt dieses Buch nicht.",
        unsaved: "Die Notiz konnte nicht gespeichert werden.",
    },
} as const;
