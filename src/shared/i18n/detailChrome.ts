// The translated texts the detail view of every owner shares; owners add their own wording.

import { t } from "./index";

/** Rating, notes, dates, footer, favourite heart and the note-not-found notice, in the current language. */
export function detailChromeTexts() {
    return {
        notes: { label: t("detail.notes"), placeholder: t("detail.addNotes") },
        dates: { started: t("detail.dateStarted"), release: t("detail.releaseDate") },
        footer: { remove: t("detail.remove"), addFavorite: t("detail.favorite.add"), edit: t("detail.edit") },
        favorite: { add: t("detail.favorite.add"), remove: t("detail.favorite.remove") },
        noteMissing: t("detail.noteNotFound"),
        status: t("detail.status"),
        openLink: t("detail.openLink"),
        openNote: t("detail.openNote"),
        ratingLabel: t("detail.rating"),
        history: {
            title: t("detail.history.title"),
            actions: { watched: t("detail.history.watched"), read: t("detail.history.read"), status: t("detail.history.status"), rating: t("detail.history.rating") },
        },
    };
}
