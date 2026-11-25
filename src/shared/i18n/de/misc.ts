export default {
    starRating: {
        unrated: "Nicht bewertet",
        star: { one: "{count} Stern", other: "{count} Sterne" },
    },
    duplicate: {
        continue: "Weiter",
    },
    datePicker: {
        today: "Heute",
        clear: "Leeren",
        previousMonth: "Vorheriger Monat",
        nextMonth: "Nächster Monat",
        formatHint: "Erwartetes Format: {format}",
        mask: {
            european: "TT/MM/JJJJ",
            american: "MM/TT/JJJJ",
            iso: "JJJJ-MM-TT",
        },
        months: {
            january: "Januar",
            february: "Februar",
            march: "März",
            april: "April",
            may: "Mai",
            june: "Juni",
            july: "Juli",
            august: "August",
            september: "September",
            october: "Oktober",
            november: "November",
            december: "Dezember",
        },
        weekdays: {
            mon: "Mo",
            tue: "Di",
            wed: "Mi",
            thu: "Do",
            fri: "Fr",
            sat: "Sa",
            sun: "So",
        },
    },
} as const;
