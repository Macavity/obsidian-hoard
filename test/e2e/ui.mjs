// UI helpers for e2e flows: hit-tested clicks and real input events through the Chrome DevTools Protocol.
// Coordinates are CSS pixels relative to the viewport, exactly what getBoundingClientRect reports (no devicePixelRatio).
import { evalJs, obs, waitFor } from "../../scripts/lib/cli.mjs";

/**
 * Spike result (Obsidian 1.14.4, Electron 43 / Chrome 150, devicePixelRatio 2): `dev:cdp` accepts
 * Input.dispatchMouseEvent, Input.insertText and Input.dispatchKeyEvent. A mouse click at the centre of a tab
 * button switched the active tab, insertText filled a search input, and Escape closed a modal. Hence "cdp".
 * Caveat: `eval` through the CLI may leave document.activeElement on <body> even though the input received the text,
 * so do not assert on activeElement; assert on the input value.
 * @type {"cdp" | "dom"}
 */
const INPUT_MODE = "cdp";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cdp = (method, params) => obs("dev:cdp", { method, params: JSON.stringify(params) });

/** JS statement that finishes every running animation (an endless one cannot finish and is left running). */
const FINISH_ANIMATIONS = `for (const a of document.getAnimations()) {
        try { a.finish(); } catch { /* endless */ }
    }`;

/**
 * JS source (an expression) that scrolls the element into view and returns `{ x, y }` (its centre, rounded) or
 * `{ error: "missing" | "hidden" | "covered" }`. Running animations are finished first: a covered or minimised window
 * gets no frames, so a modal sliding in would stay at its start and be hit-tested there.
 */
export function clickPointScript(selector) {
    return `(() => {
    ${FINISH_ANIMATIONS}
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return { error: "missing" };
    if (el.scrollIntoView) el.scrollIntoView({ block: "center" });
    const rect = el.getBoundingClientRect();
    if (el.getClientRects().length === 0 || rect.width === 0 || rect.height === 0) return { error: "hidden" };
    const x = Math.round(rect.left + rect.width / 2);
    const y = Math.round(rect.top + rect.height / 2);
    const hit = document.elementFromPoint(x, y);
    if (!hit || (hit !== el && !el.contains(hit))) return { error: "covered", by: hit ? hit.tagName.toLowerCase() + "." + String(hit.className).split(" ").join(".") : "nothing" };
    return { x, y };
})()`;
}

function point(selector) {
    const p = JSON.parse(evalJs(`JSON.stringify(${clickPointScript(selector)})`));
    if (p.error) throw new Error(`click ${selector}: ${p.error}${p.by ? ` by ${p.by}` : ""}`);
    return p;
}

/** The click point once it stops moving: scrollIntoView may animate, and a press during the scroll lands elsewhere. */
async function settledPoint(selector) {
    let p = point(selector);
    for (let i = 0; i < 10; i++) {
        await sleep(150);
        const next = point(selector);
        const same = next.x === p.x && next.y === p.y;
        p = next;
        if (same) break;
    }
    return p;
}

/**
 * Moves the pointer onto the element and returns where it ended up. Hover handlers repaint on mousemove, and the repaint
 * can move the element out from under the pointer (a label that changes width re-wraps its row), so the point is read
 * again after each move and followed, as a hand would.
 */
async function hover(selector) {
    let p = await settledPoint(selector);
    for (let i = 0; i < 3; i++) {
        cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: p.x, y: p.y });
        // a press right behind the move can hit-test against the pre-hover layout
        await sleep(80);
        const next = point(selector);
        if (next.x === p.x && next.y === p.y) break;
        p = next;
    }
    return p;
}

/** Clicks the centre of the element; throws if it is missing, hidden or covered. Leaves no hover state behind. */
export async function click(selector) {
    if (INPUT_MODE === "dom") {
        await settledPoint(selector);
        evalJs(`document.querySelector(${JSON.stringify(selector)}).click()`);
        return;
    }
    const { x, y } = await hover(selector);
    cdp("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
    cdp("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
    cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: 0, y: 0 });
}

/** Types into the focused element. */
export async function type(text) {
    if (INPUT_MODE === "dom") {
        evalJs(`(() => {
    const el = document.activeElement;
    el.value = (el.value ?? "") + ${JSON.stringify(text)};
    el.dispatchEvent(new Event("input", { bubbles: true }));
})()`);
        return;
    }
    cdp("Input.insertText", { text });
}

/**
 * Types `text` into the text field `selector` after clicking it: appended at the end, or replacing what the field holds
 * with `replace`. A text field commits on Enter or when it loses the focus; the caller presses Enter where it matters.
 */
export async function typeInto(selector, text, { replace = false } = {}) {
    await click(selector);
    evalJs(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (${replace}) el.select();
    else el.setSelectionRange(el.value.length, el.value.length);
    return 'ok';
})()`);
    await type(text);
}

const KEYS = {
    Enter: { code: "Enter", vk: 13 },
    Escape: { code: "Escape", vk: 27 },
    Tab: { code: "Tab", vk: 9 },
};

/** Presses a key on the focused element. */
export async function press(key) {
    const k = KEYS[key];
    if (!k) throw new Error(`press: unsupported key ${key}`);
    if (INPUT_MODE === "dom") {
        evalJs(`(() => {
    const el = document.activeElement ?? document.body;
    for (const type of ["keydown", "keyup"]) el.dispatchEvent(new KeyboardEvent(type, { key: ${JSON.stringify(key)}, bubbles: true }));
})()`);
        return;
    }
    const base = { key, code: k.code, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk };
    cdp("Input.dispatchKeyEvent", { type: "keyDown", ...(key === "Enter" ? { text: "\r" } : {}), ...base });
    cdp("Input.dispatchKeyEvent", { type: "keyUp", ...base });
}

/** Waits until the element exists and is visible. */
export async function waitForSelector(selector, timeoutMs = 10000) {
    await waitFor(
        () =>
            evalJs(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    return String(!!el && el.getClientRects().length > 0 && el.getBoundingClientRect().width > 0);
})()`) === "true",
        timeoutMs,
    );
}

const MODAL_COUNT = "String(document.querySelectorAll('.modal-container').length)";
const CLICK_CLOSE = `(() => {
    const close = document.querySelector('.modal-container .modal-close-button');
    if (close) close.click();
    return String(!!close);
})()`;

/**
 * Brings the page to where its next frames would take it. The phone removes a closed modal only once its closing
 * animation has finished, and a window that paints no frames (covered, minimised, on another desktop) never finishes it,
 * whatever document.visibilityState says: running animations are finished first. A hidden page also renders one frame.
 */
export function renderFrame() {
    evalJs(`(() => { ${FINISH_ANIMATIONS} return 'ok'; })()`);
    if (evalJs("document.visibilityState") !== "hidden") return;
    cdp("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: 1, height: 1, scale: 1 } });
}

/** Closes all modals: the close button if present (the phone has none), else Escape. */
export async function closeModals() {
    for (let i = 0; i < 10 && evalJs(MODAL_COUNT) !== "0"; i++) {
        if (evalJs(CLICK_CLOSE) !== "true") await press("Escape");
        await sleep(300);
        renderFrame();
    }
}
