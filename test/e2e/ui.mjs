// UI helpers: hit-tested clicks and real input through WebDriver actions, waiting for elements, closing modals and
// reading the DOM. Coordinates are CSS pixels relative to the viewport, as getBoundingClientRect reports them.
import { browser } from "@wdio/globals";
import { sleep, until } from "./support.mjs";

/**
 * Page side: scrolls the element into view and returns its centre `{ x, y }` (rounded) or
 * `{ fault: "missing" | "hidden" | "covered", by? }` (not `error`: WebDriver takes a result with that key for its own).
 */
function clickPoint(selector) {
    const doc = window.document;
    const el = doc.querySelector(selector);
    if (!el) return { fault: "missing" };
    if (el.scrollIntoView) el.scrollIntoView({ block: "center" });
    const rect = el.getBoundingClientRect();
    if (el.getClientRects().length === 0 || rect.width === 0 || rect.height === 0) return { fault: "hidden" };
    const x = Math.round(rect.left + rect.width / 2);
    const y = Math.round(rect.top + rect.height / 2);
    const hit = doc.elementFromPoint(x, y);
    if (!hit || (hit !== el && !el.contains(hit))) return { fault: "covered", by: hit ? `${hit.tagName.toLowerCase()}.${String(hit.className).split(" ").join(".")}` : "nothing" };
    return { x, y };
}

const faultOf = (selector, p) => `click ${selector}: ${p.fault}${p.by ? ` by ${p.by}` : ""}`;

/**
 * The click point. A hidden or covered element is waited for up to `patience` ms: a modal or menu sheet still sliding in
 * covers or hides it for a moment. A missing one fails at once.
 */
async function point(selector, patience = 0) {
    let p = await browser.execute(clickPoint, selector);
    for (const end = Date.now() + patience; p.fault && p.fault !== "missing" && Date.now() < end; ) {
        await sleep(100);
        p = await browser.execute(clickPoint, selector);
    }
    if (p.fault) throw new Error(faultOf(selector, p));
    return p;
}

/** The click point once it stops moving: scrollIntoView and opening animations move it, and a press then lands elsewhere. */
async function settledPoint(selector) {
    let p = await point(selector, 3000);
    for (let i = 0; i < 10; i++) {
        await sleep(150);
        const next = await point(selector);
        const same = next.x === p.x && next.y === p.y;
        p = next;
        if (same) break;
    }
    return p;
}

const mouse = () => browser.action("pointer", { parameters: { pointerType: "mouse" } });
const moveTo = (x, y) => mouse().move({ x, y, origin: "viewport", duration: 0 }).perform(true);

/**
 * Moves the pointer onto the element and returns where it ended up. Hover handlers repaint, and the repaint can move the
 * element out from under the pointer (a label that changes width re-wraps its row): the point is read again after each
 * move and followed, as a hand would.
 */
async function hover(selector) {
    let p = await settledPoint(selector);
    for (let i = 0; i < 3; i++) {
        await moveTo(p.x, p.y);
        // a press right behind the move can hit-test against the pre-hover layout
        await sleep(80);
        const next = await point(selector);
        if (next.x === p.x && next.y === p.y) break;
        p = next;
    }
    return p;
}

/** Clicks the centre of the first element matching `selector`; throws if it is missing, hidden or covered. Leaves no hover state behind. */
export async function click(selector) {
    const { x, y } = await hover(selector);
    await mouse().move({ x, y, origin: "viewport", duration: 0 }).down({ button: 0 }).up({ button: 0 }).perform(true);
    await moveTo(0, 0);
    await browser.releaseActions();
}

/** Types `text` into the focused element. */
export const type = (text) => browser.keys([...text]);

/**
 * Types `text` into the text field `selector` after clicking it: appended at the end, or replacing what the field holds
 * with `replace`. A text field commits on Enter or when it loses the focus; the caller presses Enter where it matters.
 */
export async function typeInto(selector, text, { replace = false } = {}) {
    await click(selector);
    await browser.execute(
        (sel, all) => {
            const el = window.document.querySelector(sel);
            if (all) el.select();
            else el.setSelectionRange(el.value.length, el.value.length);
        },
        selector,
        replace,
    );
    await type(text);
}

/** WebDriver key codes of the keys the specs press. */
const KEYS = { Enter: "\uE007", Escape: "\uE00C", Tab: "\uE004" };

/** Presses `key` ("Enter", "Escape" or "Tab") on the focused element. */
export async function press(key) {
    if (!KEYS[key]) throw new Error(`press: unsupported key ${key}`);
    await browser.keys(KEYS[key]);
}

/** True when the first element matching `selector` exists and has a box. */
const shown = (selector) =>
    browser.execute((sel) => {
        const el = window.document.querySelector(sel);
        return !!el && el.getClientRects().length > 0 && el.getBoundingClientRect().width > 0;
    }, selector);

/** Waits until the first element matching `selector` exists and has a box. */
export const waitForSelector = (selector, timeoutMs = 10000) => until(`selector ${selector}`, () => shown(selector), timeoutMs);

/** Number of elements matching `selector`. */
export const count = (selector) => browser.execute((sel) => window.document.querySelectorAll(sel).length, selector);

/** Trimmed texts of the elements matching `selector`. */
export const texts = (selector) => browser.execute((sel) => [...window.document.querySelectorAll(sel)].map((el) => el.textContent.trim()), selector);

/** Closes all modals: the close button if present (the phone has none), else Escape. */
export async function closeModals() {
    for (let i = 0; i < 10 && (await count(".modal-container")) > 0; i++) {
        const closed = await browser.execute(() => {
            const close = window.document.querySelector(".modal-container .modal-close-button");
            if (close) close.click();
            return !!close;
        });
        if (!closed) await press("Escape");
        await sleep(300);
    }
}
