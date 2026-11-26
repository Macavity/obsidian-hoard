import type enSettings from "../en/settings";
import type { DeepPartial } from "../index";

export default {
    heading: {
        progress: "Fortschritt und Bewertung",
        display: "Darstellung",
        statusColors: "Statusfarben",
        comicStatusColors: "Comic-Statusfarben",
        typeColors: "Typfarben",
        priorities: "Prioritäten",
        ratingTiers: "Bewertungsstufen",
        seasonColors: "Season-Farben",
        folders: "Ordner",
        sources: "Quellen",
        maintenance: "Wartung",
        quickInfo: "Kurzinfo",
    },
    autoComplete: {
        name: "Letzte Episode oder letztes Kapitel schließt ab",
        desc: "Setzt den Status auf „Abgeschlossen“, sobald alle Episoden, Kapitel oder Bände erledigt sind.",
    },
    finishDate: {
        name: "Enddatum automatisch setzen",
        desc: "Trägt das heutige Datum als Enddatum ein, wenn ein Eintrag abgeschlossen wird.",
    },
    numbering: {
        name: "Episodennummerierung",
        desc: "Absolut: Episoden werden über alle Seasons von 1 bis n gezählt. Je Season: Jede Season beginnt wieder bei 1 (nur Anzeige, die Notizen bleiben unverändert).",
        absolute: "Absolut",
        perSeason: "Je Season",
    },
    halfStar: {
        name: "Halbe Sterne",
        desc: "Halbe Sterne (0,5) beim Bewerten eines Titels erlauben. Bestehende Bewertungen bleiben unverändert.",
    },
    dateFormat: {
        name: "Datumsformat",
        desc: "Wie Daten im ganzen Plugin angezeigt und eingegeben werden. Notizen speichern Daten immer als JJJJ-MM-TT, ein Wechsel ist daher jederzeit gefahrlos.",
        european: "Europäisch: {date}",
        american: "Amerikanisch: {date}",
        iso: "ISO: {date}",
    },
    cardSize: {
        desktop: "Kartengröße auf dem Desktop",
        phone: "Kartengröße auf dem Telefon",
        value: "{label} · {px} px",
        smallest: "Am kleinsten",
        smaller: "Kleiner",
        small: "Klein",
        default: "Standard",
        large: "Groß",
        larger: "Größer",
        largest: "Am größten",
    },
    cardText: {
        name: "Kartentext",
        desc: "Wo die Poster-Karten Name, Typ und Jahr zeigen.",
        under: "Unter dem Bild",
        inside: "Im Bild",
    },
    coloredBadges: {
        name: "Farbige Typ-Badges",
        desc: "Zeigt das Typ-Badge auf Karten und in der Detailansicht als Pill in der Typfarbe. Aus: schlichter Text.",
    },
    autoCreateFolders: {
        name: "Ordner automatisch anlegen",
        desc: "Legt beim Start den Wurzelordner und die Ordner Movie, Series, Anime und Comics an, wenn sie fehlen. Aus: Ein Ordner entsteht mit seinem ersten Eintrag.",
    },
    priority: {
        add: "Priorität hinzufügen",
        addDesc: "Name und Farbe einer neuen Priorität.",
        placeholder: "Name",
        button: "Hinzufügen",
        exists: "„{name}“ gibt es schon.",
        keepOne: "Mindestens eine Priorität muss bleiben.",
    },
    rating: {
        tier: { one: "{count} Stern", other: "{count} Sterne" },
    },
    season: {
        name: "Season {number}",
        add: "Farbe hinzufügen",
        keepOne: "Mindestens eine Season-Farbe muss bleiben.",
    },
    sources: {
        tmdb: "Lese-Token (v4). Erste Wahl für Suche, Seasons, Poster, Besetzung, Regie und Trailer. Studios und Collections liefert nur TMDB.",
        omdb: "Ergänzt das IMDb-Rating mit Stimmenzahl und den Rotten-Tomatoes-Wert.",
        cinemeta: "Braucht keinen Key. Liefert Suche, Seasons, Poster, Besetzung, Regie, Trailer und IMDb-Rating, wo TMDB nichts hat.",
        tenraiEndpoint: {
            name: "Tenrai-Endpoint",
            desc: "Anime-Daten von MyAnimeList über eine API im Jikan-v4-Schema. Leer lassen für Tenrai. Nur https-Adressen ohne Login werden genutzt.",
        },
        tenraiKey: "Tenrai-Key",
        tenraiKeyDesc: "Optional. Geht als Bearer-Token nur an deinen eigenen Endpoint, nie an Tenrai.",
        test: "Testen",
        notStored: "Hoard konnte den Key auf diesem Gerät nicht speichern. Er gilt, bis Obsidian geschlossen wird.",
        status: {
            noKey: "Kein Key",
            keySet: "Key gesetzt · ungetestet",
            notTested: "Ungetestet",
            checking: "Prüfe…",
            working: "Funktioniert",
            defaultEndpoint: "Nutzt Tenrai (Standard)",
            customEndpoint: "Eigener Endpoint",
            invalidEndpoint: "Ungültige Adresse, nutzt Tenrai",
        },
        refreshAll: {
            name: "Alle Titel auffrischen",
            desc: "Holt die Quelldaten aller Titel neu.",
            button: "Auffrischen",
            confirmTitle: "Alle Titel auffrischen",
            confirm: {
                one: "Die Quellen zu {count} Titel mit Quell-ID nacheinander abfragen? Das kann dauern.",
                other: "Die Quellen zu {count} Titeln mit Quell-ID nacheinander abfragen? Das kann dauern.",
            },
            confirmSkipped: "{skipped} ohne Quell-ID werden übersprungen.",
        },
    },
    quickInfo: {
        watchlist: {
            title: "Watchlist",
            season: {
                heading: "Eine Season von Hand hinzufügen",
                s1: "Eintrag öffnen und Bearbeiten wählen. Das Feld Seasons nimmt eine Zeile je Season.",
                s2: "Eine Zeile lautet „Name: Episoden“, zum Beispiel „Season 3: 10“.",
                s3: "Übersprungene Episoden stehen in runden Klammern hinter der Anzahl, ein Erscheinungsdatum am Ende: „Season 3: 10 (4,6-7) [2027-03-01]“.",
                s4: "Zeilen anderer Form werden ignoriert. Beim Speichern behält jede Season den Fortschritt der Season an derselben Stelle.",
            },
        },
        sources: {
            title: "Quellen",
            l1: "Anime: Tenrai (MyAnimeList-Daten), ohne Key.",
            l2: "Filme und Serien: Cinemeta braucht keinen Key. TMDB und OMDb brauchen einen eigenen Key.",
            l3: "Jede verfügbare Quelle trägt bei; je Feld liefert die erste in fester Reihenfolge: Suche, Seasons, Poster, Besetzung, Regie und Trailer von TMDB, dann Cinemeta, dann OMDb.",
            l4: "Community-Bewertungen: die IMDb-Bewertung von OMDb, sonst Cinemeta; der Rotten-Tomatoes-Wert nur von OMDb; der MAL-Wert bei Anime von Tenrai.",
            l5: "Ein TMDB-Key ergänzt Collections und Studios, die keine andere Quelle hat. Ein OMDb-Key ergänzt den Rotten-Tomatoes-Wert.",
            l6: "Link einfügen: Ein AniList-Link wird in seine MyAnimeList-ID umgewandelt, die Daten kommen weiterhin von Tenrai. Quelldaten werden nur für einen Eintrag geholt, der eine Quell-ID hat oder einen Link, aus dem sie sich ableiten lässt.",
            l7: "Liefert keine Quelle, lässt sich der Eintrag immer von Hand anlegen.",
        },
    },
    maintenance: {
        rewrite: {
            name: "Alle Notiz-Eigenschaften neu schreiben",
            desc: "Schreibt die Hoard-Eigenschaften jeder Notiz neu aus dem, was Hoard liest, auch die für Bases, und ergänzt, was älteren Notizen fehlt. Werte, die Hoard nicht lesen kann, eigene Eigenschaften, der Notiztext und Date Modified bleiben, wie sie sind.",
            button: "Eigenschaften neu schreiben",
            confirmTitle: "Alle Notiz-Eigenschaften neu schreiben",
            confirm: {
                one: "Die Eigenschaften von {count} Notiz neu schreiben? Werte, die Hoard nicht lesen kann, eigene Eigenschaften und der Notiztext bleiben, wie sie sind.",
                other: "Die Eigenschaften von {count} Notizen neu schreiben? Werte, die Hoard nicht lesen kann, eigene Eigenschaften und der Notiztext bleiben, wie sie sind.",
            },
        },
    },
} as const satisfies DeepPartial<typeof enSettings>;
