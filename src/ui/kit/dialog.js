/**
 * Shared accessible modal dialog stack for DS21 screens and confirmations (UI10 / UI33).
 *
 * - Keeps Tab / Shift+Tab focus trapped inside the top dialog.
 * - Esc closes only the top dialog on the stack.
 * - Restores focus to the previously focused element on close.
 */

import { button, el } from "./controls.js";
import { restorePlace, savePlace } from "./keepPlace.js";

const FOCUSABLE_SELECTOR = [
    "button:not(:disabled):not([hidden])",
    "[href]",
    "input:not(:disabled):not([hidden])",
    "select:not(:disabled):not([hidden])",
    "textarea:not(:disabled):not([hidden])",
    "[tabindex]:not([tabindex=\"-1\"]):not([hidden])"
].join(", ");

const dialogStack = [];
let dialogCounter = 0;

/** True when at least one kit dialog is currently open. */
export function hasOpenDialog() {
    return dialogStack.length > 0;
}

/** Number of stacked open kit dialogs. */
export function topDialogCount() {
    return dialogStack.length;
}

/** Close the topmost open dialog if any (returns true when one was closed). */
export function closeTopDialog(reason = "close") {
    const top = dialogStack[dialogStack.length - 1];
    if (!top) return false;
    top.close(reason);
    return true;
}

function getFocusableElements(container) {
    if (!container?.querySelectorAll) return [];
    return [...container.querySelectorAll(FOCUSABLE_SELECTOR)].filter((node) => {
        if (node.hidden) return false;
        if (node.closest?.("[hidden]")) return false;
        return true;
    });
}

/**
 * Attach focus-trap & Escape handling to an existing modal DOM element,
 * sharing the same `dialogStack` as spec-based kit dialogs (UI10 / UI33).
 */
function attachDialog(root, { onClose, initialFocus, onKey, trigger } = {}) {
    const doc = root.ownerDocument || document;
    const win = doc.defaultView || (typeof window !== "undefined" ? window : null);
    const previous = trigger ?? doc.activeElement;
    if (!root.hasAttribute("role")) root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    if (root.tabIndex < 0) root.tabIndex = -1;

    let closed = false;
    const entry = { backdrop: root, close: () => release() };
    const isTop = () => dialogStack[dialogStack.length - 1] === entry;
    const focusFirst = () => {
        const target = initialFocus ?? getFocusableElements(root)[0] ?? root;
        try { target?.focus?.(); } catch { /* ignore */ }
    };
    const handleFocusIn = (event) => {
        if (isTop() && !root.contains(event.target)) focusFirst();
    };
    const handleKeyDown = (event) => {
        if (!isTop() || event.defaultPrevented) return;
        if (event.key === "Tab") {
            const items = getFocusableElements(root);
            if (items.length === 0) {
                event.preventDefault();
                return;
            }
            const idx = items.indexOf(doc.activeElement);
            const next = event.shiftKey ? (idx <= 0 ? items.length - 1 : idx - 1) : (idx + 1) % items.length;
            event.preventDefault();
            items[next]?.focus?.();
            return;
        }
        onKey?.(event);
        if (event.key === "Escape" && !event.defaultPrevented) {
            event.preventDefault();
            event.stopImmediatePropagation?.();
            if (!event.repeat) onClose?.();
        }
    };
    const release = () => {
        if (closed) return;
        closed = true;
        const idx = dialogStack.indexOf(entry);
        if (idx >= 0) dialogStack.splice(idx, 1);
        win?.removeEventListener("keydown", handleKeyDown);
        doc.removeEventListener("focusin", handleFocusIn);
        if (idx === dialogStack.length && previous?.isConnected) {
            try { previous.focus(); } catch { /* ignore */ }
        }
    };

    dialogStack.push(entry);
    win?.addEventListener("keydown", handleKeyDown);
    doc.addEventListener("focusin", handleFocusIn);
    focusFirst();
    return release;
}

/**
 * Open a modal dialog appended to `doc.body` and pushed onto `dialogStack`.
 * When passed an existing DOM Element as first argument, attaches shared
 * focus-trap / Escape management to it and returns a release function (UI33).
 */
export function openDialog(specOrRoot = {}, maybeOpts = {}) {
    if (specOrRoot && typeof specOrRoot === "object" && specOrRoot.nodeType === 1) {
        return attachDialog(specOrRoot, maybeOpts);
    }
    const {
        id,
        title = "",
        body = null,
        actions = [],
        role = "dialog",
        panelClass = "",
        closeOnEscape = true,
        initialFocusSelector = null,
        onClose = null,
        placeId = null, // a name here opens the dialog again where the player had scrolled to
        doc = document
    } = specOrRoot;
    dialogCounter += 1;
    const titleId = id ? `${id}-title` : `ui-dialog-title-${dialogCounter}`;
    const previousFocus = doc.activeElement && typeof doc.activeElement.focus === "function"
        ? doc.activeElement
        : null;

    const heading = title ? el("h2", { id: titleId, class: "font-heading" }, title) : null;
    const bodyWrap = el("div", { class: "ui-dialog__body" }, body);

    const actionButtons = actions.map((spec) => {
        const node = button({
            label: spec.label,
            kind: spec.kind,
            iconId: spec.iconId,
            iconOnly: spec.iconOnly,
            disabled: spec.disabled,
            disabledReason: spec.disabledReason,
            wide: spec.wide,
            onClick: (event) => spec.onClick?.(event, api)
        });
        if (spec.id) node.id = spec.id;
        return node;
    });
    const footer = actionButtons.length > 0 ? el("div", { class: "ui-dialog__actions" }, ...actionButtons) : null;

    const card = el(
        "div",
        { class: ["ui-panel", "ui-dialog", panelClass].filter(Boolean).join(" ") },
        heading,
        bodyWrap,
        footer
    );

    const backdrop = el(
        "div",
        {
            id: id || undefined,
            class: "ui ui-dialog-backdrop",
            role,
            "aria-modal": "true",
            "aria-labelledby": heading ? titleId : undefined
        },
        card
    );

    let closed = false;
    const entry = {
        backdrop,
        close: (reason = "close") => close(reason)
    };

    const handleKeyDown = (event) => {
        if (event.__dialogHandled || dialogStack[dialogStack.length - 1] !== entry) return;
        event.__dialogHandled = true;
        if (event.key === "Escape" && closeOnEscape) {
            event.preventDefault();
            event.stopPropagation();
            close("escape");
            return;
        }
        if (event.key === "Tab") {
            const focusables = getFocusableElements(card);
            if (focusables.length === 0) {
                event.preventDefault();
                return;
            }
            const first = focusables[0];
            const last = focusables[focusables.length - 1];
            const active = doc.activeElement;
            if (!card.contains(active)) {
                event.preventDefault();
                (event.shiftKey ? last : first).focus();
            } else if (event.shiftKey && active === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && active === last) {
                event.preventDefault();
                first.focus();
            }
        }
    };

    const close = (reason = "close") => {
        if (closed) return;
        closed = true;
        const idx = dialogStack.indexOf(entry);
        if (idx >= 0) dialogStack.splice(idx, 1);
        doc.removeEventListener("keydown", handleKeyDown, true);
        doc.defaultView?.removeEventListener("keydown", handleKeyDown, true);
        if (placeId) savePlace(placeId, card);
        if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
        if (previousFocus && previousFocus.isConnected) {
            try { previousFocus.focus(); } catch { /* ignore */ }
        }
        onClose?.(reason);
    };

    const api = {
        element: backdrop,
        panel: card,
        close,
        isOpen: () => !closed && dialogStack.includes(entry),
        focusInitial: () => {
            let target = initialFocusSelector ? card.querySelector(initialFocusSelector) : null;
            if (!target) target = card.querySelector(".ui-button--primary:not(:disabled)");
            if (!target) target = getFocusableElements(card)[0] || null;
            target?.focus?.();
        }
    };

    dialogStack.push(entry);
    doc.defaultView?.addEventListener("keydown", handleKeyDown, true);
    doc.addEventListener("keydown", handleKeyDown, true);
    doc.body.appendChild(backdrop);
    api.focusInitial();
    if (placeId) restorePlace(placeId, card);
    return api;
}

/**
 * DS21 confirmation alertdialog with safe default focus on the cancel button.
 */
export function confirmDialog({
    id,
    title,
    message = "",
    confirmLabel = "Confirm",
    cancelLabel = "Keep playing",
    confirmKind = "danger",
    confirmId,
    cancelId,
    onConfirm,
    onCancel,
    doc = document
} = {}) {
    let decided = false;
    const dlg = openDialog({
        id,
        title,
        role: "alertdialog",
        body: message ? el("p", { class: "ui-dialog__message" }, message) : null,
        initialFocusSelector: cancelId ? `#${cancelId}` : ".ui-dialog__actions button",
        actions: [
            {
                id: cancelId,
                label: cancelLabel,
                kind: "secondary",
                onClick: () => {
                    decided = true;
                    dlg.close("cancel");
                    onCancel?.();
                }
            },
            {
                id: confirmId,
                label: confirmLabel,
                kind: confirmKind,
                onClick: () => {
                    decided = true;
                    dlg.close("confirm");
                    onConfirm?.();
                }
            }
        ],
        onClose: (reason) => {
            if (!decided && reason === "escape") {
                onCancel?.();
            }
        },
        doc
    });
    return dlg;
}
