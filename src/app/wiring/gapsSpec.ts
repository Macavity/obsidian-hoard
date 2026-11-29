// The missing-data UI of an owner on the wiring side: texts, the rows of the gaps dialog and the tab's icons. The
// design system draws it; what an owner lacks, how to fetch it and where an entry opens come in through OwnerGaps.

import type { App } from "obsidian";
import type { GapIconsTexts } from "../../design-system/GapIcons";
import { type GapRow, type GapsModalSpec, type GapsModalTexts, openGapsModal } from "../../design-system/GapsModal";
import type { ListGaps } from "../../design-system/ListTab";
import { type EntryGap, type GapKind, type GapReason, gapIds, gapsIn } from "../../shared/domain/gaps";
import { t } from "../../shared/i18n";
import type { RefreshOwner } from "./refreshAllAction";

/** Every text of the gaps UI, resolved from i18n by the wiring. */
export interface GapsTexts {
    icons: GapIconsTexts;
    modal: GapsModalTexts;
    kind(gap: GapKind): string;
    reason(reason: GapReason): string;
}

/** What the gaps UI needs of one owner. */
export interface OwnerGaps {
    gaps(): EntryGap[];
    titleOf(id: string): string;
    /** Entries and cache changes, already debounced. */
    onChange(cb: () => void): () => void;
    fill: (ids: readonly string[]) => void;
    openEntry(id: string): void;
    openSettings(): void;
}

/** The texts of one owner; the watchlist's totals are seasons, the comics' are chapters and volumes. */
export function gapsTexts(totals: "seasons" | "chapters"): GapsTexts {
    const kinds: Record<GapKind, string> = {
        cover: t("list.gaps.kind.cover"),
        totals: t(`list.gaps.kind.${totals}`),
        seasonDates: t("list.gaps.kind.seasonDates"),
    };
    return {
        icons: {
            fillable: (count) => t("list.gaps.fillableIcon", { count }),
            elsewhere: (count) => t("list.gaps.elsewhereIcon", { count }),
        },
        modal: {
            title: t("list.gaps.title"),
            fillableHeading: t("list.gaps.fillableHeading"),
            elsewhereHeading: t("list.gaps.elsewhereHeading"),
            fill: (count) => t("list.gaps.fill", { count }),
            openSettings: t("list.gaps.openSettings"),
            empty: t("list.gaps.empty"),
        },
        kind: (gap) => kinds[gap],
        reason: (reason) => (reason.kind === "key" || reason.kind === "id" ? t(`list.gaps.reason.${reason.kind}`, { source: t(`list.gaps.source.${reason.source}`) }) : t(`list.gaps.reason.${reason.kind}`)),
    };
}

/** The gaps dialog on an owner, all its gaps or, with `only`, those of one entry. */
export function gapsModalSpec(owner: OwnerGaps, texts: GapsTexts, only?: string): GapsModalSpec {
    const row = (g: EntryGap): GapRow => ({
        id: g.id,
        title: owner.titleOf(g.id),
        kind: texts.kind(g.gap),
        reason: texts.reason(g.reason),
        category: g.category,
        settingsHint: g.reason.kind === "key",
    });
    return {
        rows: () => owner.gaps().filter((g) => only === undefined || g.id === only).map(row),
        onChange: (cb) => owner.onChange(cb),
        onOpenEntry: (id) => owner.openEntry(id),
        onFill: (ids) => owner.fill(ids),
        onOpenSettings: () => owner.openSettings(),
        texts: texts.modal,
    };
}

/** The tab's icons: the number of the owner's entries with a gap, and the dialog a click opens. */
export function listGaps(app: App, owner: OwnerGaps, texts: GapsTexts): ListGaps {
    return {
        counts: () => {
            const gaps = owner.gaps();
            // entries, not gaps: an entry that lacks its cover and its seasons counts once
            return { fillable: gapIds(gapsIn(gaps, "fillable")).length, elsewhere: gapIds(gapsIn(gaps, "elsewhere")).length };
        },
        onChange: (cb) => owner.onChange(cb),
        open: () => void openGapsModal(app, gapsModalSpec(owner, texts)),
        texts: texts.icons,
    };
}

/** Entries + cache changes as one subscription that calls back once after `wait` ms of quiet; a bulk run changes the cache per entry. */
export function debouncedChanges(sources: ((cb: () => void) => () => void)[], wait = 150): (cb: () => void) => () => void {
    return (cb) => {
        let timer: number | undefined;
        const offs = sources.map((on) =>
            on(() => {
                window.clearTimeout(timer);
                timer = window.setTimeout(cb, wait);
            }),
        );
        return () => {
            window.clearTimeout(timer);
            for (const off of offs) off();
        };
    };
}

/** An owner's gaps from its bulk owner: titles from `names`, changes from `sources` (debounced), fetching by `fill`. */
export function ownerGaps(
    owner: Pick<RefreshOwner, "gaps">,
    names: { get(id: string): { name: string } | undefined },
    sources: ((cb: () => void) => () => void)[],
    actions: Pick<OwnerGaps, "fill" | "openEntry" | "openSettings">,
): OwnerGaps {
    return {
        gaps: () => owner.gaps(),
        titleOf: (id) => names.get(id)?.name ?? id,
        onChange: debouncedChanges(sources),
        ...actions,
    };
}
