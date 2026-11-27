/** A thin full-width progress bar (DetailFrame.css); `percent` is 0 to 100. */
export function renderDetailBar(host: HTMLElement, percent: number): void {
    const bar = host.createDiv({ cls: "hoard-detail__bar" });
    bar.createDiv({ cls: "hoard-detail__bar-fill" }).setCssProps({ "--hoard-detail-progress": `${percent}%` });
}
