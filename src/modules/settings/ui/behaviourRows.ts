import type { SettingDefinitionGroup } from "obsidian";
import { t } from "../../../shared/i18n";
import type { EpisodeNumbering } from "../domain/model";
import { isOneOf } from "./controls";
import { type FolderInput, type RootActions, rootRow } from "./rootRow";
import { type RowContext, toggleRow } from "./rowContext";

const NUMBERING: readonly EpisodeNumbering[] = ["absolute", "per-season"];

/** How progress and ratings are written: the four behaviour settings (R8). */
export function progressGroup(ctx: RowContext): SettingDefinitionGroup {
    const numbering = ctx.controls.bind("episodeNumbering", {
        is: isOneOf(NUMBERING),
        get: (s) => s.episodeNumbering,
        set: (s, v) => { s.episodeNumbering = v; },
    });
    return {
        type: "group",
        heading: t("settings.heading.progress"),
        items: [
            toggleRow(ctx, "autoCompleteOnLastEpisode", t("settings.autoComplete.name"), t("settings.autoComplete.desc")),
            toggleRow(ctx, "setFinishDateAutomatically", t("settings.finishDate.name"), t("settings.finishDate.desc")),
            {
                name: t("settings.numbering.name"),
                desc: t("settings.numbering.desc"),
                control: {
                    type: "dropdown",
                    key: numbering,
                    options: { "absolute": t("settings.numbering.absolute"), "per-season": t("settings.numbering.perSeason") },
                },
            },
            toggleRow(ctx, "halfStarRatings", t("settings.halfStar.name"), t("settings.halfStar.desc")),
        ],
    };
}

/** Folder creation on start (R17). */
export function foldersGroup(ctx: RowContext, root: RootActions, folderInput: FolderInput): SettingDefinitionGroup {
    return {
        type: "group",
        heading: t("settings.heading.folders"),
        items: [rootRow(ctx, root, folderInput), toggleRow(ctx, "autoCreateFolders", t("settings.autoCreateFolders.name"), t("settings.autoCreateFolders.desc"))],
    };
}
