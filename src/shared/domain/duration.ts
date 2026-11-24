/** Comma-grouped thousands, independent of the OS locale: a dot would read back as a decimal. */
const grouped = (n: number): string => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** Minutes as `0m`, `45m`, `2h` or `2h 15m`; hours from 1000 on are grouped (`1,250h`). */
export function formatDuration(minutes: number): string {
    const total = Math.round(minutes);
    if (!(total > 0)) return "0m";
    const h = Math.floor(total / 60);
    const m = total % 60;
    if (h === 0) return `${m}m`;
    return m === 0 ? `${grouped(h)}h` : `${grouped(h)}h ${m}m`;
}
