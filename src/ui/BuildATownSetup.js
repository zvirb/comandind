/**
 * GM39 — Build a town setup dialog and town-only resource bar.
 */

import { BUILD_A_TOWN_DATA, TOWN_RESOURCE_KEYS, createBuildATownState, getTownResourceBar } from "../game/buildATownMode.js";
import { button, el } from "./kit/controls.js";

export function renderTownResourceBar(state, _doc = document) {
    const bar = el("div", {
        class: "ui town-res-bar",
        role: "region",
        "aria-label": "Town resources"
    });
    const values = getTownResourceBar(state);
    for (const key of TOWN_RESOURCE_KEYS) {
        bar.appendChild(
            el("span", { class: "town-res-bar__item", "data-res": key },
                el("span", { class: "town-res-bar__label" }, key[0].toUpperCase() + key.slice(1)),
                el("span", { class: "town-res-bar__val" }, String(values[key]))
            )
        );
    }
    return bar;
}

export class BuildATownSetup {
    constructor({ doc = document, parent = null, onStart = null, onCancel = null } = {}) {
        this.doc = doc;
        this.parent = parent || doc.body;
        this.onStart = onStart;
        this.onCancel = onCancel;
        this.options = {
            region: "temperate",
            mapSize: "medium",
            startKind: "five-carts",
            nature: "normal",
            endMode: "open"
        };
        this.root = null;
        this._build();
    }

    _selectRow(label, name, choices) {
        const select = el("select", {
            class: "bat-setup__select",
            "aria-label": label,
            "data-field": name,
            onchange: (e) => { this.options[name] = e.target.value; }
        });
        for (const [val, text] of choices) {
            const opt = el("option", { value: val, selected: this.options[name] === val }, text);
            select.appendChild(opt);
        }
        return el("label", { class: "bat-setup__row" }, el("span", {}, label), select);
    }

    _build() {
        this.root = el("div", {
            id: "build-a-town-setup",
            class: "ui bat-setup",
            role: "dialog",
            "aria-label": "Build a town setup"
        });
        this.root.appendChild(el("h2", { class: "bat-setup__title" }, "Build a town (No army)"));
        this.root.appendChild(this._selectRow("Region", "region", BUILD_A_TOWN_DATA.regions.map((r) => [r, r[0].toUpperCase() + r.slice(1)])));
        this.root.appendChild(this._selectRow("Map size", "mapSize", Object.entries(BUILD_A_TOWN_DATA.mapSizes).map(([k, v]) => [k, `${k[0].toUpperCase() + k.slice(1)} (${v})`])));
        this.root.appendChild(this._selectRow("Start", "startKind", Object.entries(BUILD_A_TOWN_DATA.starts).map(([k, v]) => [k, v.label])));
        this.root.appendChild(this._selectRow("Nature", "nature", Object.entries(BUILD_A_TOWN_DATA.natureLevels).map(([k, v]) => [k, v.label])));
        this.root.appendChild(this._selectRow("End mode", "endMode", BUILD_A_TOWN_DATA.endModes.map((e) => [e, e[0].toUpperCase() + e.slice(1)])));
        this.root.appendChild(
            el("div", { class: "bat-setup__actions" },
                button({ label: "Start town", kind: "primary", onClick: () => this.onStart?.(createBuildATownState(this.options)) }),
                button({ label: "Cancel", onClick: () => this.onCancel?.() })
            )
        );
        if (this.parent) this.parent.appendChild(this.root);
    }

    destroy() {
        this.root?.remove?.();
        this.root = null;
    }
}
