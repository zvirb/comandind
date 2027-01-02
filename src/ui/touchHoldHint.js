/**
 * Touch hold-for-hint helper (UI62 / DS30):
 * - Strips keyboard shortcut names and mouse verbs on touch/phone.
 * - Holding a finger on any HUD control for 500 ms displays its hint tooltip
 *   without activating the button when the finger lifts.
 * - Moving > 12 px cancels the timer so sideways card scrolling stays smooth.
 */

import { computeTooltipPosition } from "./BuildTooltip.js";
import { el } from "./kit/controls.js";

export const HOLD_HINT_DELAY_MS = 500;
export const HOLD_MOVE_SLOP_PX = 12;

const HINT_TARGET_SELECTOR = [
    "button",
    "[role=\"tab\"]",
    "[role=\"switch\"]",
    "[data-explain-key]",
    ".ui-cameo"
].join(", ");

/**
 * Strip hotkey annotations (`(Esc)`, `(F1)`, `(Shift+A)`) and rewrite mouse
 * verbs into touch verbs so phone/touch hints never mention keys or clicks.
 */
export function stripKeyHints(text) {
    if (typeof text !== "string") return "";
    return text
        // Remove trailing or inline parenthetical hotkey hints like " (Esc)", " (Q)", " (F1)", " (Ctrl+S)"
        .replace(/\s*\((?:(?:Ctrl|Alt|Shift|Meta)\+)*(?:[A-Z0-9]|F\d{1,2}|Esc|Space|Tab|Enter|Home|End|Del|Backspace|PgUp|PgDn|[.,/?+\-−↑↓←→])(?:[–-](?:[A-Z0-9]|F\d{1,2}))?\)/g, "")
        .replace(/Right-click or press × to cancel/gi, "Tap × to cancel")
        .replace(/Right-click to view[^.]*\.?/gi, "")
        .replace(/Double click to go there/gi, "Tap twice to go there")
        .replace(/Double click/gi, "Tap twice")
        .replace(/\s{2,}/g, " ")
        .replace(/\.\s*\./g, ".")
        .trim()
        .replace(/[:.\s]+$/, (m) => (m.includes(".") ? "." : ""));
}

/**
 * Install delegated 500 ms touch-hold hints across HUD controls.
 * Uses `buildTooltip` for cameo tiles with `_buildTipModel`, `resourceBar`
 * for `[data-explain-key]` elements, and a floating `#touch-hold-tip` elsewhere.
 */
export function installTouchHoldHints({
    root = typeof document !== "undefined" ? document.body : null,
    doc = typeof document !== "undefined" ? document : null,
    win = typeof window !== "undefined" ? window : null,
    buildTooltip = null,
    resourceBar = null,
    delayMs = HOLD_HINT_DELAY_MS,
    moveSlopPx = HOLD_MOVE_SLOP_PX
} = {}) {
    if (!root || !doc) return { destroy() {}, hide() {} };

    const tipEl = el("div", {
        id: "touch-hold-tip",
        class: "ui touch-hold-tip",
        role: "tooltip",
        hidden: true
    });
    doc.body?.appendChild?.(tipEl);

    let timer = null;
    let startX = 0;
    let startY = 0;
    let activeTarget = null;
    let activePointerId = null;
    let shownThisPress = false;
    let suppressClickUntil = 0;

    const clearTimer = () => {
        if (timer !== null) {
            clearTimeout(timer);
            timer = null;
        }
    };

    const hideTip = () => {
        tipEl.hidden = true;
        buildTooltip?.hideNow?.();
        resourceBar?.hideExplanation?.();
    };

    const positionTip = (anchor) => {
        const vw = win?.innerWidth || 863;
        const vh = win?.innerHeight || 360;
        const aRect = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { top: 0, bottom: 48, left: 0, right: 48, width: 48, height: 48 };
        const tRect = tipEl.getBoundingClientRect ? tipEl.getBoundingClientRect() : { width: 220, height: 44 };
        const w = tRect.width || 220;
        const h = tRect.height || 44;
        const preferredTop = aRect.top - h - 8 >= 8 ? aRect.top - h - 8 : Math.min(vh - h - 8, aRect.bottom + 8);
        const left = Math.max(8, Math.min(vw - w - 8, aRect.left + (aRect.width || 0) / 2 - w / 2));
        tipEl.style.left = `${Math.round(left)}px`;
        tipEl.style.top = `${Math.round(Math.max(8, preferredTop))}px`;
    };

    const showFor = (target) => {
        if (target._buildTipModel && buildTooltip) {
            const cleanModel = {
                ...target._buildTipModel,
                name: stripKeyHints(target._buildTipModel.name || ""),
                statusNote: stripKeyHints(target._buildTipModel.statusNote || "")
            };
            buildTooltip.schedule(target, cleanModel, target.closest?.(".base-panel") || target);
            if (buildTooltip.el && buildTooltip._renderAndPlace) {
                buildTooltip._clearShow?.();
                buildTooltip._renderAndPlace(cleanModel);
                const pos = computeTooltipPosition(
                    target.getBoundingClientRect?.() || { top: 0, left: 0, right: 0, bottom: 0 },
                    target.closest?.(".base-panel")?.getBoundingClientRect?.() || target.getBoundingClientRect?.() || { left: 0, right: 0 },
                    { width: buildTooltip.el.getBoundingClientRect?.().width || 240, height: buildTooltip.el.getBoundingClientRect?.().height || 140 },
                    { width: win?.innerWidth || 863, height: win?.innerHeight || 360 }
                );
                buildTooltip.el.style.left = `${pos.left}px`;
                buildTooltip.el.style.top = `${pos.top}px`;
            }
            return true;
        }
        const explainKey = target.dataset?.explainKey;
        if (explainKey && resourceBar?.showExplanation) {
            resourceBar.showExplanation(explainKey, target);
            return true;
        }
        const raw = target.getAttribute?.("data-hint")
            || target.getAttribute?.("aria-description")
            || target.getAttribute?.("title")
            || target.getAttribute?.("aria-label")
            || target.textContent
            || "";
        const text = stripKeyHints(raw);
        if (!text) return false;
        tipEl.textContent = text;
        tipEl.hidden = false;
        positionTip(target);
        return true;
    };

    const beginHold = (target, x, y, pointerId = null) => {
        clearTimer();
        activeTarget = target;
        activePointerId = pointerId;
        startX = x;
        startY = y;
        shownThisPress = false;
        timer = setTimeout(() => {
            timer = null;
            if (!activeTarget || !activeTarget.isConnected) return;
            if (showFor(activeTarget)) {
                shownThisPress = true;
                suppressClickUntil = (win?.performance?.now?.() ?? Date.now()) + 600;
            }
        }, delayMs);
    };

    const onPointerDown = (event) => {
        if (event.pointerType && event.pointerType !== "touch" && event.pointerType !== "pen") return;
        const target = event.target?.closest?.(HINT_TARGET_SELECTOR);
        if (!target || !root.contains(target)) {
            clearTimer();
            hideTip();
            return;
        }
        hideTip();
        beginHold(target, event.clientX ?? 0, event.clientY ?? 0, event.pointerId ?? null);
    };

    const onPointerMove = (event) => {
        if (!activeTarget || timer === null) return;
        if (activePointerId !== null && event.pointerId !== undefined && event.pointerId !== activePointerId) return;
        if (Math.hypot((event.clientX ?? 0) - startX, (event.clientY ?? 0) - startY) > moveSlopPx) {
            clearTimer();
            activeTarget = null;
        }
    };

    const endHold = () => {
        clearTimer();
        activeTarget = null;
        activePointerId = null;
        if (shownThisPress) {
            shownThisPress = false;
            suppressClickUntil = (win?.performance?.now?.() ?? Date.now()) + 600;
        }
    };

    const onClickCapture = (event) => {
        const now = win?.performance?.now?.() ?? Date.now();
        if (now < suppressClickUntil) {
            event.preventDefault();
            event.stopPropagation();
            suppressClickUntil = 0;
        }
    };

    const onTouchStart = (event) => {
        if (event.touches?.length > 1) {
            clearTimer();
            activeTarget = null;
            return;
        }
        const touch = event.touches?.[0];
        if (!touch) return;
        const target = event.target?.closest?.(HINT_TARGET_SELECTOR);
        if (!target || !root.contains(target)) {
            clearTimer();
            hideTip();
            return;
        }
        if (timer !== null && activeTarget === target) return;
        hideTip();
        beginHold(target, touch.clientX ?? 0, touch.clientY ?? 0, touch.identifier ?? null);
    };

    const onTouchMove = (event) => {
        if (!activeTarget || timer === null) return;
        const touch = [...(event.touches || [])].find((t) => activePointerId === null || t.identifier === activePointerId) ?? event.touches?.[0];
        if (!touch) return;
        if (Math.hypot((touch.clientX ?? 0) - startX, (touch.clientY ?? 0) - startY) > moveSlopPx) {
            clearTimer();
            activeTarget = null;
        }
    };

    root.addEventListener("pointerdown", onPointerDown, true);
    win?.addEventListener?.("pointermove", onPointerMove, true);
    win?.addEventListener?.("pointerup", endHold, true);
    win?.addEventListener?.("pointercancel", endHold, true);
    root.addEventListener("touchstart", onTouchStart, { capture: true, passive: true });
    win?.addEventListener?.("touchmove", onTouchMove, { capture: true, passive: true });
    win?.addEventListener?.("touchend", endHold, { capture: true, passive: true });
    win?.addEventListener?.("touchcancel", endHold, { capture: true, passive: true });
    root.addEventListener("click", onClickCapture, true);

    return {
        hide: hideTip,
        destroy() {
            clearTimer();
            hideTip();
            root.removeEventListener("pointerdown", onPointerDown, true);
            win?.removeEventListener?.("pointermove", onPointerMove, true);
            win?.removeEventListener?.("pointerup", endHold, true);
            win?.removeEventListener?.("pointercancel", endHold, true);
            root.removeEventListener("touchstart", onTouchStart, true);
            win?.removeEventListener?.("touchmove", onTouchMove, true);
            win?.removeEventListener?.("touchend", endHold, true);
            win?.removeEventListener?.("touchcancel", endHold, true);
            root.removeEventListener("click", onClickCapture, true);
            tipEl.remove?.();
        }
    };
}
