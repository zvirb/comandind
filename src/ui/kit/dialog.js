/** One active keyboard scope per document, including nested confirmations. */
const stacks = new WeakMap();

export function openDialog(root, { onClose, initialFocus, onKey, trigger } = {}) {
    const doc = root.ownerDocument;
    const win = doc.defaultView;
    const stack = stacks.get(doc) ?? [];
    stacks.set(doc, stack);
    const previous = trigger ?? doc.activeElement;
    if (!root.hasAttribute("role")) root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    root.tabIndex = -1;
    stack.push(root);
    const active = () => stack.at(-1) === root;
    const focus = () => (initialFocus ?? root).focus();
    const contain = (event) => {
        if (active() && !root.contains(event.target)) focus();
    };
    const key = (event) => {
        if (!active() || event.defaultPrevented) return;
        if (event.key === "Tab") {
            const items = [...root.querySelectorAll("button,input,select,textarea,a[href],[tabindex]")]
                .filter(node => node.tabIndex >= 0 && !node.matches(":disabled")
                    && !node.closest("[hidden],[inert]") && win.getComputedStyle(node).display !== "none");
            const index = items.indexOf(doc.activeElement);
            const next = event.shiftKey ? (index <= 0 ? items.length - 1 : index - 1) : (index + 1) % items.length;
            event.preventDefault();
            (items[next] ?? root).focus();
            return;
        }
        onKey?.(event);
        if (event.key === "Escape" && !event.defaultPrevented) {
            event.preventDefault();
            event.stopImmediatePropagation();
            if (!event.repeat) onClose();
        }
    };
    win.addEventListener("keydown", key);
    doc.addEventListener("focusin", contain);
    focus();
    return () => {
        const index = stack.indexOf(root);
        if (index < 0) return;
        win.removeEventListener("keydown", key);
        doc.removeEventListener("focusin", contain);
        stack.splice(index, 1);
        if (index === stack.length && previous?.isConnected) previous.focus();
    };
}
