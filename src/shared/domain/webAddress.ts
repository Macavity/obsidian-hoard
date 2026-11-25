const WEB_ADDRESS = /^https?:\/\//i;

/** Whether a value from a note is an http or https address; only those become a link or load as an image. */
export function isWebAddress(value: string): boolean {
    return WEB_ADDRESS.test(value);
}
