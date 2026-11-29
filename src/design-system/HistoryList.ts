// HistoryList: the collapsible history of an entry in a detail view, newest line first.

import type { HistoryAction, HistoryEvent } from "../shared/domain/history";

export interface HistoryTexts {
    title: string;
    actions: Record<HistoryAction, string>;
}

/** Redraws `host`; an empty history marks it `is-empty` and draws nothing. An open section stays open. */
export function renderHistory(host: HTMLElement, events: readonly HistoryEvent[], texts: HistoryTexts, statusLabel: (s: string) => string): void {
    const wasOpen = host.querySelector("details")?.hasAttribute("open") ?? false;
    host.empty();
    host.toggleClass("is-empty", events.length === 0);
    if (events.length === 0) return;
    const box = host.createEl("details", { cls: "hoard-detail__history-box" });
    if (wasOpen) box.setAttribute("open", "");
    box.createEl("summary", { cls: "hoard-detail__label", text: texts.title });
    const list = box.createDiv({ cls: "hoard-detail__history-list" });
    for (const event of [...events].sort((a, b) => b.at.localeCompare(a.at))) {
        const row = list.createDiv({ cls: "hoard-detail__history-row" });
        row.createSpan({ cls: "hoard-detail__history-time", text: event.at });
        row.createSpan({ cls: "hoard-detail__history-action", text: texts.actions[event.action] });
        row.createSpan({ cls: "hoard-detail__history-detail", text: detailText(event, statusLabel) });
    }
}

function detailText(event: HistoryEvent, statusLabel: (s: string) => string): string {
    if (event.action !== "status") return event.detail;
    return event.detail
        .split(" → ")
        .map(statusLabel)
        .join(" → ");
}
