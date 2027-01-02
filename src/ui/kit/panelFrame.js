/**
 * Shared movable, pinnable, closable, resizable HUD panel frame (UI24 / DS28).
 *
 * All in-match panels use this single frame (or `compactHeader: true` for the
 * single-row 32 px top resource bar). Clicks, wheel scrolls and right-clicks on
 * the frame never propagate through to the battlefield canvas.
 */

import { el, icon } from "./controls.js";

const KEY_STEP_PX = 16;
const KEY_STEP_FAST_PX = 48;

function stopToBattlefield(node) {
    for (const evt of ["mousedown", "pointerdown", "click", "wheel", "contextmenu"]) {
        node.addEventListener(evt, (event) => {
            event.stopPropagation();
        });
    }
}

export function createPanelFrame({
    id,
    elementId = null,
    className = "",
    title,
    faction = "factionA",
    closable = true,
    resizable = false,
    pinned = false,
    compactHeader = false,
    content = null,
    onDragStart = null,
    onDragMove = null,
    onDragEnd = null,
    onKeyMove = null,
    onResizeStart = null,
    onResizeMove = null,
    onResizeEnd = null,
    onResetSize = null,
    onKeyResize = null,
    onPinToggle = null,
    onClose = null,
    extraActions = [],
    doc = document
} = {}) {
    let isPinned = Boolean(pinned);

    const actionButtons = Array.isArray(extraActions)
        ? extraActions.filter(Boolean).map(({ id: btnId = null, action = "custom", label, title: btnTitle = label, content: btnContent = "", className: btnClass = "", onClick = null }) => el(
            "button",
            {
                type: "button",
                id: btnId || undefined,
                class: ["ui-frame__btn", btnClass].filter(Boolean).join(" "),
                "data-frame-action": action,
                title: btnTitle,
                "aria-label": label,
                onclick: (event) => {
                    event.stopPropagation();
                    onClick?.(event);
                }
            },
            btnContent
        ))
        : [];

    const pinBtn = el("button", {
        type: "button",
        class: "ui-frame__btn",
        "data-frame-action": "pin",
        "aria-pressed": String(isPinned),
        title: isPinned ? `Unpin ${title} panel` : `Pin ${title} panel`,
        "aria-label": isPinned ? `Unpin ${title} panel` : `Pin ${title} panel`,
        onclick: (event) => {
            event.stopPropagation();
            onPinToggle?.(!isPinned);
        }
    }, icon(isPinned ? "pinned" : "unpinned"));

    const closeBtn = closable ? el("button", {
        type: "button",
        class: "ui-frame__btn ui-frame__btn--close",
        "data-frame-action": "close",
        title: `Close ${title} panel`,
        "aria-label": `Close ${title} panel`,
        onclick: (event) => {
            event.stopPropagation();
            onClose?.();
        }
    }, icon("close")) : null;

    const header = el(
        "div",
        {
            class: compactHeader ? "ui-frame__grip" : "ui-frame__header",
            tabindex: "0",
            role: "toolbar",
            "aria-label": `${title} panel — drag or use arrow keys to move`
        },
        compactHeader
            ? el("span", { class: "ui-frame__dots", "aria-hidden": "true" }, "⋮⋮")
            : el("span", { class: "ui-frame__title" }, title),
        compactHeader
            ? pinBtn
            : el("div", { class: "ui-frame__actions" }, ...actionButtons, pinBtn, closeBtn)
    );

    const body = compactHeader
        ? null
        : el("div", { class: "ui-frame__body" }, ...(Array.isArray(content) ? content : content ? [content] : []));

    const resizeHandle = resizable ? el("button", {
        type: "button",
        class: "ui-frame__resize",
        "data-frame-action": "resize",
        tabindex: "0",
        title: `Drag corner to resize ${title} (double-click to reset size)`,
        "aria-label": `Resize ${title} panel`
    }, icon("resize")) : null;

    const frameProps = {
        id: elementId || undefined,
        class: ["ui", compactHeader ? "ui-frame--compact" : "ui-panel ui-frame", className].filter(Boolean).join(" "),
        "data-panel-id": id,
        "data-faction": faction,
        "data-pinned": isPinned ? "true" : "false",
        "aria-label": title
    };

    const root = compactHeader
        ? el("header", frameProps, header, ...(Array.isArray(content) ? content : content ? [content] : []))
        : el("section", frameProps, header, body, resizeHandle);

    stopToBattlefield(root);

    // Drag by header / grip
    let dragging = false;
    let dragOrigin = null;
    const onPointerMoveDrag = (event) => {
        if (!dragging || !dragOrigin) return;
        onDragMove?.(event.clientX - dragOrigin.x, event.clientY - dragOrigin.y);
    };
    const onPointerUpDrag = () => {
        if (!dragging) return;
        dragging = false;
        dragOrigin = null;
        root.classList.remove("is-dragging");
        doc.defaultView?.removeEventListener("pointermove", onPointerMoveDrag);
        doc.defaultView?.removeEventListener("pointerup", onPointerUpDrag);
        doc.defaultView?.removeEventListener("blur", onPointerUpDrag);
        onDragEnd?.();
    };
    header.addEventListener("pointerdown", (event) => {
        if (event.button !== 0 || isPinned) return;
        if (event.target.closest?.("button[data-frame-action]")) return;
        event.preventDefault();
        dragging = true;
        dragOrigin = { x: event.clientX, y: event.clientY };
        root.classList.add("is-dragging");
        onDragStart?.();
        doc.defaultView?.addEventListener("pointermove", onPointerMoveDrag);
        doc.defaultView?.addEventListener("pointerup", onPointerUpDrag);
        doc.defaultView?.addEventListener("blur", onPointerUpDrag);
    });

    // Keyboard movement on focused header
    header.addEventListener("keydown", (event) => {
        if (event.target.closest?.("button[data-frame-action]")) return;
        const step = event.shiftKey ? KEY_STEP_FAST_PX : KEY_STEP_PX;
        let dx = 0;
        let dy = 0;
        if (event.key === "ArrowLeft") dx = -step;
        else if (event.key === "ArrowRight") dx = step;
        else if (event.key === "ArrowUp") dy = -step;
        else if (event.key === "ArrowDown") dy = step;
        else if (event.key === "Home") {
            event.preventDefault();
            onResetSize?.();
            return;
        } else {
            return;
        }
        if (isPinned) return;
        event.preventDefault();
        onKeyMove?.(dx, dy);
    });

    // Corner resize handle
    let resizing = false;
    let resizeOrigin = null;
    const onPointerMoveResize = (event) => {
        if (!resizing || !resizeOrigin) return;
        onResizeMove?.(event.clientX - resizeOrigin.x, event.clientY - resizeOrigin.y);
    };
    const onPointerUpResize = () => {
        if (!resizing) return;
        resizing = false;
        resizeOrigin = null;
        root.classList.remove("is-resizing");
        doc.defaultView?.removeEventListener("pointermove", onPointerMoveResize);
        doc.defaultView?.removeEventListener("pointerup", onPointerUpResize);
        onResizeEnd?.();
    };
    if (resizeHandle) {
        resizeHandle.addEventListener("pointerdown", (event) => {
            if (event.button !== 0) return;
            event.preventDefault();
            event.stopPropagation();
            resizing = true;
            resizeOrigin = { x: event.clientX, y: event.clientY };
            root.classList.add("is-resizing");
            onResizeStart?.();
            doc.defaultView?.addEventListener("pointermove", onPointerMoveResize);
            doc.defaultView?.addEventListener("pointerup", onPointerUpResize);
        });
        resizeHandle.addEventListener("dblclick", (event) => {
            event.preventDefault();
            event.stopPropagation();
            onResetSize?.();
        });
        resizeHandle.addEventListener("keydown", (event) => {
            const step = event.shiftKey ? KEY_STEP_FAST_PX : KEY_STEP_PX;
            let dw = 0;
            let dh = 0;
            if (event.key === "ArrowLeft") dw = -step;
            else if (event.key === "ArrowRight") dw = step;
            else if (event.key === "ArrowUp") dh = -step;
            else if (event.key === "ArrowDown") dh = step;
            else if (event.key === "Home") {
                event.preventDefault();
                onResetSize?.();
                return;
            } else {
                return;
            }
            event.preventDefault();
            onKeyResize?.(dw, dh);
        });
    }

    return {
        root,
        header,
        body,
        actionButtons,
        pinBtn,
        closeBtn,
        resizeHandle,
        setPinned(nextPinned) {
            isPinned = Boolean(nextPinned);
            root.dataset.pinned = isPinned ? "true" : "false";
            pinBtn.setAttribute("aria-pressed", String(isPinned));
            pinBtn.replaceChildren(icon(isPinned ? "pinned" : "unpinned"));
            pinBtn.title = isPinned ? `Unpin ${title} panel` : `Pin ${title} panel`;
            pinBtn.setAttribute("aria-label", pinBtn.title);
        },
        setTitle(text) {
            if (!compactHeader) {
                const label = header.querySelector(".ui-frame__title");
                if (label) label.textContent = text;
            }
        },
        destroy() {
            onPointerUpDrag();
            onPointerUpResize();
        }
    };
}
