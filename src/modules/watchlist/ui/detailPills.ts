// Status and priority pills of the detail view (R3, R4).

import { type PillOption, renderPillSelect } from "../../../design-system/PillSelect";
import { t } from "../../../shared/i18n";
import { labelFor } from "../../../shared/i18n/labels";
import { PICKABLE_STATUSES, type WatchStatus, isWatchStatus } from "../domain/model";
import { stampWatched, withStatus } from "../domain/progress";
import { NEUTRAL_COLOR } from "../../../shared/domain/color";
import type { DetailEditor, DetailSettings } from "./detailContext";

const COMPLETED: WatchStatus = "Completed";

const statusColor = (status: string, settings: DetailSettings): string =>
    isWatchStatus(status) ? settings.statusColors[status] : NEUTRAL_COLOR;

/** The status in its colour; a value outside the vocabulary shows as written in the neutral colour. */
export function renderStatusPill(host: HTMLElement, editor: DetailEditor): void {
    const settings = editor.settings();
    const status = editor.current().status;
    const options: PillOption[] = PICKABLE_STATUSES.map((s) => ({ value: s, label: labelFor("status", s), color: settings.statusColors[s] }));
    renderPillSelect(host, {
        text: labelFor("status", status),
        color: statusColor(status, settings),
        label: t("detail.status"),
        options,
        selected: status,
        cls: "hoard-detail__status",
        onPick: (value) => {
            if (!isWatchStatus(value)) return;
            void editor.edit((e) => stampWatched(e, withStatus(e, value), new Date()));
        },
    });
}

/** The priority in its colour, muted without one; Completed keeps it empty (progress R8). */
export function renderPriorityPill(host: HTMLElement, editor: DetailEditor): void {
    const settings = editor.settings();
    const priority = editor.current().priority;
    const known = settings.priorities.find((p) => p.name === priority);
    const options: PillOption[] = [
        ...settings.priorities.map((p) => ({ value: p.name, label: labelFor("priority", p.name), color: p.color })),
        { value: "", label: t("detail.noPriority"), color: "" },
    ];
    renderPillSelect(host, {
        text: priority ? labelFor("priority", priority) : t("detail.noPriority"),
        color: priority ? (known?.color ?? NEUTRAL_COLOR) : "",
        label: t("detail.priority"),
        options,
        selected: priority,
        cls: "hoard-detail__priority",
        onPick: (value) => {
            void editor.edit((e) => (e.status === COMPLETED ? e : { ...e, priority: value }));
        },
    });
}
