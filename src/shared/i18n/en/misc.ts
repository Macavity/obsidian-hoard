// Text of the type-free design-system components.
const misc = {
    starRating: {
        unrated: "Not rated",
        star: { one: "{count} star", other: "{count} stars" },
    },
    duplicate: {
        continue: "Continue",
    },
    datePicker: {
        today: "Today",
        clear: "Clear",
        previousMonth: "Previous month",
        nextMonth: "Next month",
        formatHint: "Expected format: {format}",
        mask: {
            european: "DD/MM/YYYY",
            american: "MM/DD/YYYY",
            iso: "YYYY-MM-DD",
        },
        months: {
            january: "January",
            february: "February",
            march: "March",
            april: "April",
            may: "May",
            june: "June",
            july: "July",
            august: "August",
            september: "September",
            october: "October",
            november: "November",
            december: "December",
        },
        weekdays: {
            mon: "Mon",
            tue: "Tue",
            wed: "Wed",
            thu: "Thu",
            fri: "Fri",
            sat: "Sat",
            sun: "Sun",
        },
    },
} as const;

export default misc;
