// The books tab's texts: the chrome every list shares, in the books' own words where they differ.

import type { ListTabTexts } from "../../../design-system/listTexts";
import { t } from "../../../shared/i18n";
import { labelFor } from "../../../shared/i18n/labels";
import { listTabTexts } from "../../../shared/i18n/listChrome";

export function booksTabTexts(): ListTabTexts {
    return listTabTexts("books", {
        // the books share the comics' status names and labels
        byStatus: (key) => labelFor("comicStatus", key),
        byCategory: (key) => key || t("list.noCategory"),
    });
}
