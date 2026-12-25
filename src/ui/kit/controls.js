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

/**
 * kind: "secondary" (default), "primary" or "danger". An icon-only button needs
 * its label too: it becomes the tooltip and the screen reader name.
 */
export function button({ label, kind = "secondary", iconId, iconOnly = false, disabled = false, pressed, wide = false, state, onClick } = {}) {
    const classes = ["ui-button", kind !== "secondary" && `ui-button--${kind}`, iconOnly && "ui-button--icon", wide && "ui-button--wide", state && `is-${state}`];
    return el("button", {
        type: "button",
        class: classes.filter(Boolean).join(" "),
        disabled,
        title: iconOnly ? label : undefined,
        "aria-label": iconOnly ? label : undefined,
        "aria-pressed": pressed === undefined ? undefined : String(pressed),
        onclick: onClick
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

/** items: [{ id, label, ready }]. `ready` shows the dot for finished production. */
export function tabs({ label, items, selected = items[0].id, onSelect = () => {} }) {
    const list = el("div", { class: "ui-tabs", role: "tablist", "aria-label": label });
    const select = (id, focus = false) => {
        items.forEach((item, i) => {
            const on = item.id === id;
            list.children[i].setAttribute("aria-selected", String(on));
            list.children[i].tabIndex = on ? 0 : -1;
            if (on && focus) list.children[i].focus();
        });
    };
    items.forEach((item, i) => list.append(el("button", {
        type: "button", role: "tab", class: `ui-tab${item.ready ? " has-ready" : ""}`,
        onclick: () => { select(item.id); onSelect(item.id); },
        onkeydown: (event) => {
            const next = stepIndex(event.key, i, items.length);
            if (next === null) return;
            event.preventDefault();
            select(items[next].id, true);
            onSelect(items[next].id);
        }
    }, item.label)));
    select(selected);
    return list;
}

export function toggle({ label, on = false, disabled = false, onChange = () => {} }) {
    const node = el("button", {
        type: "button", role: "switch", class: "ui-toggle", "aria-checked": String(on), disabled,
        onclick: () => {
            const next = node.getAttribute("aria-checked") !== "true";
            node.setAttribute("aria-checked", String(next));
            onChange(next);
        }
    }, el("span", { class: "ui-toggle__track" }), label);
    return node;
}

export function slider({ label, value = 50, min = 0, max = 100, step = 1, format = (v) => `${v}%`, disabled = false, onChange = () => {} }) {
    const out = el("output");
    const input = el("input", { type: "range", min, max, step, value, disabled, "aria-label": label });
    const sync = () => {
        out.textContent = format(Number(input.value));
        input.style.setProperty("--fill", `${((input.value - min) / (max - min)) * 100}%`);
        input.setAttribute("aria-valuetext", out.textContent);
    };
    input.addEventListener("input", () => { sync(); onChange(Number(input.value)); });
    sync();
    return el("div", { class: `ui-slider${disabled ? " is-disabled" : ""}` }, el("span", { class: "ui-slider__label" }, label), input, out);
}

/** options: [{ id, label }]. Opens on click, Enter or arrow; Esc closes and keeps the old choice. */
export function dropdown({ label, options, selected = options[0].id, disabled = false, onSelect = () => {} }) {
    let current = Math.max(0, options.findIndex((o) => o.id === selected));
    let active = current;
    const text = el("span", {}, options[current].label);
    const list = el("ul", { class: "ui-dropdown__list", role: "listbox", "aria-label": label, hidden: true });
    const trigger = el("button", {
        type: "button", class: "ui-button ui-dropdown__button", disabled,
        "aria-haspopup": "listbox", "aria-expanded": "false", "aria-label": `${label}: ${options[current].label}`
    }, text);

    const paint = () => {
        [...list.children].forEach((li, i) => {
            li.classList.toggle("is-active", i === active);
            li.setAttribute("aria-selected", String(i === current));
        });
    };
    const open = (show) => {
        list.hidden = !show;
        trigger.setAttribute("aria-expanded", String(show));
        active = current;
        paint();
    };
    const choose = (index) => {
        current = index;
        text.textContent = options[index].label;
        trigger.setAttribute("aria-label", `${label}: ${options[index].label}`);
        open(false);
        onSelect(options[index].id);
    };

    options.forEach((option, i) => list.append(el("li", {
        role: "option", onmousedown: (event) => event.preventDefault(), onclick: () => choose(i)
    }, option.label)));
    trigger.addEventListener("click", () => (list.hidden ? open(true) : choose(active)));
    trigger.addEventListener("blur", () => open(false));
    trigger.addEventListener("keydown", (event) => {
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
    return el("div", { class: `ui-dropdown${disabled ? " is-disabled" : ""}` }, trigger, list);
}

export function panel(title, ...children) {
    return el("section", { class: "ui-panel" }, title ? el("h3", { class: "font-heading" }, title) : null, ...children);
}
