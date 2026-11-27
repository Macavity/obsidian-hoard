/**
 * Whether an event target lies inside `el`. `target instanceof Node` is false for a node of a popout
 * window, which has its own `Node`, so the node is recognized by its shape instead.
 */
export function isInside(el: Node, target: EventTarget | null): boolean {
    return target !== null && "nodeType" in target && el.contains(target as Node);
}
