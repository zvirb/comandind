/** DS08 controls as plain DOM elements. Styles are in kit.css; import that once per page. */
import { ICONS } from "../../theme/icons.js";

/** Small element helper: `el("p", { class: "x", onclick }, "text", child)`. */
export function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(props)) {
        if (value === undefined || value === false) continue;
        if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
        else if (name === "style") node.style.cssText = value;
        else node.setAttribute(name, value === true ? "" : value);
    }
    node.append(...children.flat().filter((child) => child !== null && child !== undefined));
    return node;
}

/** An icon element from the DS06 set. The markup is ours, never user text. */
export function icon(id) {
    if (!ICONS[id]) throw new Error(`Unknown icon: ${id}`);
    const holder = document.createElement("span");
    holder.innerHTML = ICONS[id];
    return holder.firstElementChild;
}

function normalizeDisabled(disabled, disabledReason) {
    const reason = typeof disabledReason === "string" && disabledReason.trim() ? disabledReason.trim() : null;
    const softDisabled = Boolean(reason);
    const nativeDisabled = Boolean(disabled) && !softDisabled;
    return { reason, softDisabled, nativeDisabled, isDisabled: Boolean(disabled) || softDisabled };
}

function isActivationKey(key) {
    return key === "Enter" || key === " " || key === "Spacebar";
}

/**
 * kind: "secondary" (default), "primary" or "danger". An icon-only button needs
 * its label too: it becomes the tooltip and the screen reader name.
 * Passing `disabledReason` keeps the button keyboard-focusable (`aria-disabled="true"`)
 * so hover and focus tooltips still explain why it is unavailable (DS22).
 */
export function button({ label, kind = "secondary", iconId, iconOnly = false, disabled = false, disabledReason, pressed, wide = false, state, onClick } = {}) {
    const { reason, softDisabled, nativeDisabled, isDisabled } = normalizeDisabled(disabled, disabledReason);
    const classes = ["ui-button", kind !== "secondary" && `ui-button--${kind}`, iconOnly && "ui-button--icon", wide && "ui-button--wide", state && `is-${state}`];
    const title = reason
        ? (iconOnly ? `${label} — ${reason}` : reason)
        : (iconOnly ? label : undefined);
    return el("button", {
        type: "button",
        class: classes.filter(Boolean).join(" "),
        disabled: nativeDisabled,
        "aria-disabled": softDisabled ? "true" : undefined,
        "data-disabled-reason": reason || undefined,
        title,
        "aria-label": iconOnly ? label : undefined,
        "aria-pressed": pressed === undefined ? undefined : String(pressed),
        onclick: (event) => {
            if (isDisabled) {
                event.preventDefault();
                return;
            }
            onClick?.(event);
        },
        onkeydown: (event) => {
            if (isDisabled && isActivationKey(event.key)) {
                event.preventDefault();
                event.stopPropagation();
            }
        }
    }, iconId ? icon(iconId) : null, iconOnly ? null : label);
}

/** Arrow keys that step through a list; returns the new index or null. */
export function stepIndex(key, index, count) {
    if (key === "ArrowRight" || key === "ArrowDown") return (index + 1) % count;
    if (key === "ArrowLeft" || key === "ArrowUp") return (index - 1 + count) % count;
    if (key === "Home") return 0;
    if (key === "End") return count - 1;
    return null;
}

/**
 * items: [{ id, label, ready, disabled, disabledReason }].
 * `ready` shows the dot for finished production.
 * Disabled tabs stay focusable with arrow keys so users can read `disabledReason`,
 * but ignore click/Enter/Space and never fire `onSelect`.
 */
export function tabs({ label, items, selected = items[0].id, onSelect = () => {} }) {
    const list = el("div", { class: "ui-tabs", role: "tablist", "aria-label": label });
    const itemDisabled = items.map((item) => normalizeDisabled(item.disabled, item.disabledReason));
    let selectedId = selected;
    const paintTabIndex = (focusedIndex) => {
        items.forEach((_, i) => {
            list.children[i].tabIndex = i === focusedIndex ? 0 : -1;
        });
    };
    const select = (id, focus = false) => {
        const targetIndex = items.findIndex((item) => item.id === id);
        if (targetIndex < 0) return;
        selectedId = id;
        items.forEach((item, i) => {
            const on = item.id === selectedId;
            list.children[i].setAttribute("aria-selected", String(on));
            if (on && focus) list.children[i].focus();
        });
        paintTabIndex(targetIndex);
    };
    const moveFocus = (index) => {
        paintTabIndex(index);
        list.children[index].focus();
    };
    items.forEach((item, i) => {
        const { reason, isDisabled } = itemDisabled[i];
        list.append(el("button", {
            type: "button",
            role: "tab",
            class: `ui-tab${item.ready ? " has-ready" : ""}`,
            "aria-disabled": isDisabled ? "true" : undefined,
            "data-disabled-reason": reason || undefined,
            title: reason || undefined,
            onclick: (event) => {
                if (isDisabled) {
                    event.preventDefault();
                    return;
                }
                select(item.id);
                onSelect(item.id);
            },
            onkeydown: (event) => {
                if (isDisabled && isActivationKey(event.key)) {
                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }
                const next = stepIndex(event.key, i, items.length);
                if (next === null) return;
                event.preventDefault();
                if (itemDisabled[next].isDisabled) {
                    moveFocus(next);
                } else {
                    select(items[next].id, true);
                    onSelect(items[next].id);
                }
            }
        }, item.label));
    });
    select(selected);
    return list;
}

export function toggle({ label, on = false, disabled = false, disabledReason, onChange = () => {} }) {
    const { reason, softDisabled, nativeDisabled, isDisabled } = normalizeDisabled(disabled, disabledReason);
    const node = el("button", {
        type: "button",
        role: "switch",
        class: "ui-toggle",
        "aria-checked": String(on),
        disabled: nativeDisabled,
        "aria-disabled": softDisabled ? "true" : undefined,
        "data-disabled-reason": reason || undefined,
        title: reason || undefined,
        onclick: (event) => {
            if (isDisabled) {
                event.preventDefault();
                return;
            }
            const next = node.getAttribute("aria-checked") !== "true";
            node.setAttribute("aria-checked", String(next));
            onChange(next);
        },
        onkeydown: (event) => {
            if (isDisabled && isActivationKey(event.key)) {
                event.preventDefault();
                event.stopPropagation();
            }
        }
    }, el("span", { class: "ui-toggle__track" }), label);
    return node;
}

export function slider({ label, value = 50, min = 0, max = 100, step = 1, format = (v) => `${v}%`, disabled = false, onChange = () => {}, onRelease = null }) {
    const out = el("output");
    const input = el("input", { type: "range", min, max, step, value, disabled, "aria-label": label });
    const sync = () => {
        out.textContent = format(Number(input.value));
        input.style.setProperty("--fill", `${((input.value - min) / (max - min)) * 100}%`);
        input.setAttribute("aria-valuetext", out.textContent);
    };
    input.addEventListener("input", () => { sync(); onChange(Number(input.value)); });
    if (typeof onRelease === "function") {
        input.addEventListener("change", () => onRelease(Number(input.value)));
    }
    sync();
    return el("div", { class: `ui-slider${disabled ? " is-disabled" : ""}` }, el("span", { class: "ui-slider__label" }, label), input, out);
}

/**
 * Decide whether a dropdown list opens downward or flips upward, and clamp
 * its max height inside the viewport with margin.
 */
export function computeDropdownPlacement({ triggerRect, listHeight = 0, viewportHeight = 720, margin = 8, gap = 2 } = {}) {
    const top = triggerRect?.top ?? 0;
    const bottom = triggerRect?.bottom ?? 0;
    const spaceBelow = Math.max(0, viewportHeight - bottom - margin - gap);
    const spaceAbove = Math.max(0, top - margin - gap);
    const openUp = listHeight > spaceBelow && spaceAbove > spaceBelow;
    const available = openUp ? spaceAbove : spaceBelow;
    const maxHeight = available > 0 ? Math.floor(Math.min(listHeight || available, available)) : 0;
    return { openUp, maxHeight };
}

/** options: [{ id, label }]. Opens on click, Enter or arrow; Esc closes and keeps the old choice. */
export function dropdown({ label, options, selected = options[0].id, disabled = false, disabledReason, onSelect = () => {} }) {
    const { reason, softDisabled, nativeDisabled, isDisabled } = normalizeDisabled(disabled, disabledReason);
    let current = Math.max(0, options.findIndex((o) => o.id === selected));
    let active = current;
    const text = el("span", {}, options[current].label);
    const list = el("ul", { class: "ui-dropdown__list", role: "listbox", "aria-label": label, hidden: true });
    const trigger = el("button", {
        type: "button",
        class: "ui-button ui-dropdown__button",
        disabled: nativeDisabled,
        "aria-disabled": softDisabled ? "true" : undefined,
        "data-disabled-reason": reason || undefined,
        title: reason || undefined,
        "aria-haspopup": "listbox",
        "aria-expanded": "false",
        "aria-label": `${label}: ${options[current].label}`
    }, text);

    let interactingInList = false;
    let clearInteractTimer = null;
    let outsideCleanup = null;
    const isPhoneLayout = () => trigger.ownerDocument?.documentElement?.dataset?.layout === "phone";

    const paint = () => {
        [...list.children].forEach((li, i) => {
            li.classList.toggle("is-active", i === active);
            li.setAttribute("aria-selected", String(i === current));
        });
    };
    const updatePlacement = () => {
        const view = trigger.ownerDocument?.defaultView || (typeof window !== "undefined" ? window : null);
        const viewportHeight = view?.innerHeight ?? 720;
        const triggerRect = trigger.getBoundingClientRect ? trigger.getBoundingClientRect() : { top: 0, bottom: 0 };
        const rectHeight = list.getBoundingClientRect ? list.getBoundingClientRect().height : 0;
        const listHeight = Math.max(list.scrollHeight || 0, rectHeight || 0);
        const { openUp, maxHeight } = computeDropdownPlacement({ triggerRect, listHeight, viewportHeight });
        list.classList.toggle("is-up", openUp);
        list.style.maxHeight = maxHeight > 0 ? `${maxHeight}px` : "";
    };
    let root = null;
    const detachOutside = () => {
        if (outsideCleanup) {
            outsideCleanup();
            outsideCleanup = null;
        }
    };
    const open = (show) => {
        list.hidden = !show;
        trigger.setAttribute("aria-expanded", String(show));
        active = current;
        detachOutside();
        if (show) {
            list.style.maxHeight = "";
            if (isPhoneLayout()) {
                list.classList.remove("is-up");
                list.children[current]?.scrollIntoView?.({ block: "nearest" });
            } else {
                updatePlacement();
            }
            const doc = trigger.ownerDocument || (typeof document !== "undefined" ? document : null);
            if (doc?.addEventListener) {
                const onOutside = (event) => {
                    if (!root || !root.isConnected || !root.contains(event.target)) {
                        open(false);
                    }
                };
                doc.addEventListener("pointerdown", onOutside, true);
                outsideCleanup = () => doc.removeEventListener("pointerdown", onOutside, true);
            }
        } else {
            interactingInList = false;
            if (clearInteractTimer) {
                clearTimeout(clearInteractTimer);
                clearInteractTimer = null;
            }
            list.classList.remove("is-up");
            list.style.maxHeight = "";
        }
        paint();
    };
    const choose = (index) => {
        current = index;
        text.textContent = options[index].label;
        trigger.setAttribute("aria-label", `${label}: ${options[index].label}`);
        open(false);
        onSelect(options[index].id);
    };

    // Keep pointer interaction with the list or its scrollbar from blurring the trigger and closing the menu.
    // On touch, never preventDefault() pointerdown or native vertical scrolling inside the sheet stops working.
    const markListPress = (event) => {
        interactingInList = true;
        if (clearInteractTimer) {
            clearTimeout(clearInteractTimer);
            clearInteractTimer = null;
        }
        if (event.pointerType !== "touch") event.preventDefault();
    };
    const releaseListPress = () => {
        if (clearInteractTimer) clearTimeout(clearInteractTimer);
        clearInteractTimer = setTimeout(() => {
            interactingInList = false;
            clearInteractTimer = null;
        }, 0);
    };
    list.addEventListener("mousedown", markListPress);
    list.addEventListener("pointerdown", markListPress);
    list.addEventListener("pointerup", releaseListPress);
    list.addEventListener("pointercancel", releaseListPress);
    list.addEventListener("mouseup", releaseListPress);

    options.forEach((option, i) => list.append(el("li", {
        role: "option",
        onmousedown: markListPress,
        onpointerdown: markListPress,
        onclick: () => {
            releaseListPress();
            choose(i);
        }
    }, option.label)));
    trigger.addEventListener("click", (event) => {
        if (isDisabled) {
            event.preventDefault();
            return;
        }
        if (list.hidden) open(true);
        else choose(active);
    });
    trigger.addEventListener("blur", () => {
        if (!interactingInList) open(false);
    });
    trigger.addEventListener("keydown", (event) => {
        if (isDisabled) {
            if (isActivationKey(event.key)) {
                event.preventDefault();
                event.stopPropagation();
            }
            return;
        }
        if (event.key === "Escape" && !list.hidden) {
            event.stopPropagation();
            open(false);
            return;
        }
        const next = stepIndex(event.key, active, options.length);
        if (next === null) return;
        event.preventDefault();
        if (list.hidden) open(true);
        else {
            active = next;
            paint();
        }
    });
    paint();
    root = el("div", { class: `ui-dropdown${isDisabled ? " is-disabled" : ""}` }, trigger, list);
    return root;
}

export function panel(title, ...children) {
    return el("section", { class: "ui-panel" }, title ? el("h3", { class: "font-heading" }, title) : null, ...children);
}
