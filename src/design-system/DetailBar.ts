/** A thin full-width progress bar (DetailFrame.css); `percent` is 0 to 100. */
export function renderDetailBar(host: HTMLElement, percent: number): void {
    const bar = host.createDiv({ cls: "hoard-detail__bar" });
    bar.createDiv({ cls: "hoard-detail__bar-fill" }).setCssProps({ "--hoard-detail-progress": `${percent}%` });
}

/** The progress line of a detail view, redrawn into `host`: `text`, and with a `percent` also its label and a bar. */
export function paintDetailStats(host: HTMLElement, text: string, percent?: { value: number; label: string }): void {
    host.empty();
    host.createDiv({ cls: "hoard-detail__stat-line", text: percent ? `${text} · ${percent.label}` : text });
    if (percent) renderDetailBar(host, percent.value);
}
