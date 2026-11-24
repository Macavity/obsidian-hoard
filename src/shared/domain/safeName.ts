const UNSAFE = /[*"\\/<>:|?]/g;
/** Obsidian hides dot-files. */
const LEADING_DOTS = /^\.+/;
/** Windows refuses these device names as file names. */
const WINDOWS_DEVICE = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;

/** A file name every OS and Obsidian accept: unsafe characters and leading dots become `-`, device names get a `-`. */
export function safeName(name: string): string {
    const safe = name.replace(UNSAFE, "-").replace(LEADING_DOTS, (dots) => "-".repeat(dots.length));
    return WINDOWS_DEVICE.test(safe) ? `${safe}-` : safe;
}
