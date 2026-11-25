import type enSettings from "../en/settings";
import type { DeepPartial } from "../index";

export default {
    heading: {
        progress: "Fortschritt und Bewertung",
        display: "Darstellung",
        statusColors: "Statusfarben",
        typeColors: "Typfarben",
        priorities: "Prioritäten",
        ratingTiers: "Bewertungsstufen",
        seasonColors: "Season-Farben",
        folders: "Ordner",
    },
    autoComplete: {
        name: "Letzte Episode schließt ab",
        desc: "Setzt den Status auf „Abgeschlossen“, sobald alle Episoden gesehen sind.",
    },
    finishDate: {
        name: "Enddatum automatisch setzen",
        desc: "Trägt das heutige Datum als Enddatum ein, wenn ein Titel abgeschlossen wird.",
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
        desc: "Legt beim Start den Wurzelordner und die Ordner Movie, Series und Anime an, wenn sie fehlen. Aus: Ein Ordner entsteht mit seinem ersten Eintrag.",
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
} as const satisfies DeepPartial<typeof enSettings>;
