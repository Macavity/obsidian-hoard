// The comics tab's texts: the chrome every list shares, in the comics' own words where they differ.

import type { ListTabTexts } from "../../../design-system/listTexts";
import { t } from "../../../shared/i18n";
import { labelFor } from "../../../shared/i18n/labels";
import { listTabTexts } from "../../../shared/i18n/listChrome";

export function comicsTabTexts(): ListTabTexts {
    return listTabTexts("comics", {
        byStatus: (key) => labelFor("comicStatus", key),
        byCategory: (key) => key || t("list.noCategory"),
    });
}
