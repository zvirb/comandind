import * as PIXI from "pixi.js";
import {
    DATA_BASE_PATH,
    DATA_FILES,
    NEUTRAL_FACTION,
    RESOURCE_ID,
    colorToHex,
    normalizeDefinitions,
    parseColor,
    placeholderKey,
    placeholderLayout,
    placeholderShape,
    standInShape,
    rosterForFaction
} from "../data/gameData.js";
import { fetchWithRetries } from "../utils/retry.js";
import { DataValidationError, resolveWeapons, validateGameData } from "../data/dataValidation.js";
import { resolveWarheads } from "../ecs/combat/damage.js";
import { DEFAULT_TILE_SIZE } from "../map/TileMap.js";

/**
 * Loads unit, building, weapon, warhead, armour, faction and rules data from
 * `public/assets/data`, validates it against `src/data/schemas` (startup fails
 * with a readable DataValidationError), and draws coloured placeholder shapes
 * for entities that have no art yet.
 *
 * In dev the files hot reload: `reload()` re-fetches and swaps the data in only
 * if it is valid. Atlas art comes from TextureAtlasManager.
 */
export class GameDataLoader {
    constructor({ basePath = DATA_BASE_PATH, fetchFn } = {}) {
        this.basePath = basePath;
        this.fetchFn = fetchFn || ((url) => fetchWithRetries(url, { cache: "no-store" }));
        this.units = new Map();
        this.buildings = new Map();
        this.weapons = new Map();
        this.armour = new Map();
        this.factions = new Map();
        this.rules = {};
        this.emotions = {};
        this.townRules = {};
        this.textures = new Map();
        this.retiredTextures = [];
        this.reloadListeners = new Set();
        this.loaded = false;
    }

    /** Fetch and parse every data file. Throws on HTTP or JSON errors. */
    async fetchRawData() {
        const results = await Promise.all(DATA_FILES.map(async (name) => {
            const url = `${this.basePath}/${name}.json`;
            const response = await this.fetchFn(url);
            if (!response.ok) {
                throw new Error(`Failed to load ${url}: HTTP ${response.status}`);
            }
            try {
                return [name, await response.json()];
            } catch (error) {
                throw new Error(`${name}.json is not valid JSON: ${error.message}`);
            }
        }));
        return Object.fromEntries(results);
    }

    /** Validate raw data and make it the live data. Throws DataValidationError. */
    applyRawData(raw) {
        const errors = validateGameData(raw);
        if (errors.length > 0) throw new DataValidationError(errors);

        this.warheads = normalizeDefinitions(raw.warheads);
        this.weapons = resolveWarheads(normalizeDefinitions(raw.weapons), this.warheads);
        this.armour = normalizeDefinitions(raw.armour);
        this.units = resolveWeapons(normalizeDefinitions(raw.units), this.weapons);
        this.buildings = resolveWeapons(normalizeDefinitions(raw.buildings), this.weapons);
        this.factions = normalizeDefinitions(raw.factions);
        this.rules = raw.rules || {};
        this.emotions = raw.emotions || {};
        this.townRules = raw["town-rules"] || {};
        this.loaded = true;
        return this;
    }

    async loadGameData() {
        return this.applyRawData(await this.fetchRawData());
    }

    /**
     * Re-fetch the data files (dev hot reload). Valid data replaces the live
     * data and clears cached placeholder textures so new entities pick up the
     * change; invalid data is rejected and the old data stays in use.
     *
     * @returns {Promise<{ok: boolean, error?: Error}>}
     */
    async reload() {
        try {
            this.applyRawData(await this.fetchRawData());
        } catch (error) {
            return { ok: false, error };
        }
        // Live sprites may still use the old textures; free them on destroy().
        this.retiredTextures.push(...this.textures.values());
        this.textures.clear();
        for (const listener of this.reloadListeners) listener(this);
        return { ok: true };
    }

    /** Call `listener(loader)` after each successful reload. Returns an unsubscribe function. */
    onReload(listener) {
        this.reloadListeners.add(listener);
        return () => this.reloadListeners.delete(listener);
    }

    getWeaponInfo(weaponId) {
        return this.weapons.get(weaponId) || null;
    }

    getArmourInfo(armourId) {
        return this.armour.get(armourId) || null;
    }

    getUnitInfo(unitId) {
        return this.units.get(unitId) || null;
    }

    getBuildingInfo(buildingId) {
        return this.buildings.get(buildingId) || null;
    }

    getResourceInfo(resourceId) {
        if (resourceId && this.rules.resources?.[resourceId]) {
            return this.rules.resources[resourceId];
        }
        return this.rules[RESOURCE_ID] || { id: resourceId || RESOURCE_ID };
    }

    getAvailableResources() {
        return Object.values(this.rules.resources || {});
    }

    getAvailableUnits() {
        return [...this.units.values()];
    }

    getAvailableBuildings() {
        return [...this.buildings.values()];
    }

    getUnitsByFaction(factionId) {
        return rosterForFaction(this.units, factionId, "units");
    }

    getBuildingsByFaction(factionId) {
        return rosterForFaction(this.buildings, factionId, "buildings");
    }

    getFactionColor(factionId) {
        if (factionId === "civilian") return 0xf2f4f7;
        const faction = this.factions.get(factionId) || this.factions.get(NEUTRAL_FACTION);
        return parseColor(faction && faction.color);
    }

    getTileSize() {
        return this.rules.tileSize || DEFAULT_TILE_SIZE;
    }

    /**
     * Placeholder texture for a unit, building or the resource, coloured by faction.
     * @param {"unit"|"building"|"resource"} kind
     */
    getPlaceholderTexture(kind, id, factionId = NEUTRAL_FACTION, colorOverride = null) {
        const hasOverride = Number.isFinite(colorOverride);
        const baseKey = placeholderKey(kind, id, factionId);
        const key = hasOverride ? `${baseKey}:${colorToHex(colorOverride)}` : baseKey;
        if (this.textures.has(key)) return this.textures.get(key);

        let def;
        let color;
        if (kind === "resource") {
            def = { ...this.getResourceInfo(id), id };
            color = hasOverride ? colorOverride : parseColor(def.color);
        } else {
            def = (kind === "building" ? this.getBuildingInfo(id) : this.getUnitInfo(id)) || { id };
            color = hasOverride ? colorOverride : this.getFactionColor(factionId);
        }

        const texture = drawPlaceholder(placeholderShape(kind, def, color, this.getTileSize()));
        this.textures.set(key, texture);
        return texture;
    }

    /**
     * Stand-in for a unit or building with no drawing yet (B31): a building site,
     * a pole, a covered vehicle, a boat, a soldier or an aircraft in the size of
     * the real one, with a small band of team colour and a shadow, and no text.
     * @param {"unit"|"building"} kind
     * @param {object} [knownDef] the definition, when it is not in units.json or buildings.json (town buildings)
     */
    getStandInTexture(kind, id, factionId = NEUTRAL_FACTION, teamColor = null, knownDef = null) {
        const color = Number.isFinite(teamColor) ? teamColor : this.getFactionColor(factionId);
        const key = `standin:${kind}:${id}:${colorToHex(color)}`;
        if (this.textures.has(key)) return this.textures.get(key);
        const def = knownDef || (kind === "building" ? this.getBuildingInfo(id) : this.getUnitInfo(id)) || { id };
        let texture;
        try {
            texture = drawStandIn(standInShape(kind, { ...def, id }, this.getTileSize()), color, id);
        } catch {
            // No canvas to draw on (a test page without one): the plain placeholder, which such pages stub
            return this.getPlaceholderTexture(kind, id, factionId, color);
        }
        this.textures.set(key, texture);
        return texture;
    }

    destroy() {
        for (const texture of [...this.textures.values(), ...this.retiredTextures]) {
            texture.destroy(true);
        }
        this.textures.clear();
        this.retiredTextures = [];
        this.reloadListeners.clear();
    }
}

const PLACEHOLDER_FONT_SIZE = 8;
const PLACEHOLDER_RESOLUTION = 3; // keeps the small id label readable

function drawPlaceholder({ shape, width, height, color, label }) {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const font = `${PLACEHOLDER_FONT_SIZE}px sans-serif`;
    ctx.font = font;
    const layout = placeholderLayout({ width, height }, ctx.measureText(label).width, PLACEHOLDER_FONT_SIZE);
    canvas.width = layout.width * PLACEHOLDER_RESOLUTION; // resizing resets the context
    canvas.height = layout.height * PLACEHOLDER_RESOLUTION;
    ctx.scale(PLACEHOLDER_RESOLUTION, PLACEHOLDER_RESOLUTION);

    ctx.save();
    ctx.translate((layout.width - width) / 2, (layout.height - height) / 2);
    ctx.fillStyle = colorToHex(color);
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 1;

    ctx.beginPath();
    if (shape === "circle") {
        ctx.arc(width / 2, height / 2, Math.min(width, height) / 2 - 0.5, 0, Math.PI * 2);
    } else if (shape === "triangle") {
        ctx.moveTo(width / 2, 0.5);
        ctx.lineTo(width - 0.5, height - 0.5);
        ctx.lineTo(0.5, height - 0.5);
        ctx.closePath();
    } else if (shape === "diamond") {
        ctx.moveTo(width / 2, 0.5);
        ctx.lineTo(width - 0.5, height / 2);
        ctx.lineTo(width / 2, height - 0.5);
        ctx.lineTo(0.5, height / 2);
        ctx.closePath();
    } else {
        ctx.rect(0.5, 0.5, width - 1, height - 1);
    }
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.font = font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 2;
    ctx.strokeText(label, layout.labelX, layout.labelY);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(label, layout.labelX, layout.labelY);

    return PIXI.Texture.from({ resource: canvas, resolution: PLACEHOLDER_RESOLUTION }, true);
}

const STAND_IN_RESOLUTION = 3;
const SHADOW = "rgba(0, 0, 0, 0.28)";
const OUTLINE = "#141418";

/** A small, steady number from an id, so each stand-in's crates and folds differ but never flicker. */
function idHash(id) {
    let hash = 2166136261;
    for (const char of String(id)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
    return hash >>> 0;
}

/**
 * Draws a stand-in of `width` x `height` game pixels, centred in its texture as the
 * placeholder was. The sun comes from the top left like in the drawings, so the
 * shadow falls to the bottom right, inside a margin that is the same on all sides.
 */
function drawStandIn({ form, width, height }, color, id) {
    const margin = Math.max(3, Math.round(Math.min(width, height) * 0.12));
    const canvas = document.createElement("canvas");
    canvas.width = (width + 2 * margin) * STAND_IN_RESOLUTION;
    canvas.height = (height + 2 * margin) * STAND_IN_RESOLUTION;
    const ctx = canvas.getContext("2d");
    ctx.scale(STAND_IN_RESOLUTION, STAND_IN_RESOLUTION);
    ctx.translate(margin, margin);
    ctx.lineJoin = "round";
    const team = colorToHex(color);
    const hash = idHash(id);
    const box = (x, y, w, h, fill, line = OUTLINE) => {
        ctx.fillStyle = fill;
        ctx.fillRect(x, y, w, h);
        if (line) {
            ctx.strokeStyle = line;
            ctx.lineWidth = 0.75;
            ctx.strokeRect(x + 0.375, y + 0.375, w - 0.75, h - 0.75);
        }
    };
    const shadow = (draw, dx, dy) => {
        ctx.save();
        ctx.translate(dx, dy);
        ctx.fillStyle = SHADOW;
        draw();
        ctx.restore();
    };

    if (form === "site") {
        const lift = Math.max(2, Math.round(Math.min(width, height) * 0.08));
        shadow(() => ctx.fillRect(2, 2, width - 2, height - 2), lift, lift);
        // Concrete slab of the whole ground plan
        box(0, 0, width, height, "#8d8a82");
        ctx.fillStyle = "#a19e96";
        ctx.fillRect(1.5, 1.5, width - 3, 2);
        // Scaffolding round a tarpaulin
        const inset = Math.max(3, Math.round(Math.min(width, height) * 0.14));
        const tw = width - 2 * inset;
        const th = height - 2 * inset;
        ctx.strokeStyle = "#5b5f66";
        ctx.lineWidth = 1;
        ctx.strokeRect(inset - 1.5, inset - 1.5, tw + 3, th + 3);
        for (let x = inset - 1.5; x <= inset + tw + 1.5; x += Math.max(6, tw / 4)) {
            ctx.beginPath();
            ctx.moveTo(x, inset - 1.5);
            ctx.lineTo(x, inset + th + 1.5);
            ctx.stroke();
        }
        box(inset, inset, tw, th, "#7d7456");
        ctx.strokeStyle = "rgba(40, 36, 24, 0.45)";
        ctx.lineWidth = 0.75;
        for (let i = 1; i <= 2 + (hash % 2); i++) {
            const y = inset + (th * i) / (3 + (hash % 2));
            ctx.beginPath();
            ctx.moveTo(inset + 1, y);
            ctx.lineTo(inset + tw - 1, y + ((hash >> i) % 3) - 1);
            ctx.stroke();
        }
        // Team band along the tarpaulin's lower edge
        box(inset, inset + th - Math.max(2, th * 0.12), tw, Math.max(2, th * 0.12), team, null);
        // Crates on the slab
        const crate = Math.max(3, Math.round(Math.min(width, height) * 0.13));
        const corners = [[1, height - crate - 1], [width - crate - 1, 1], [width - crate - 1, height - crate - 1]];
        corners.slice(0, 2 + (hash % 2)).forEach(([x, y]) => box(x, y, crate, crate, "#8a6a3c"));
    } else if (form === "mast") {
        const base = Math.max(4, Math.round(width * 0.3));
        const cx = width / 2;
        const foot = height * 0.78;
        shadow(() => {
            ctx.beginPath();
            ctx.moveTo(cx, foot);
            ctx.lineTo(cx + height * 0.45, foot - height * 0.2);
            ctx.lineWidth = 2;
            ctx.strokeStyle = SHADOW;
            ctx.stroke();
        }, 0, 0);
        box(cx - base / 2, foot - base / 2, base, base, "#8d8a82");
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(cx, foot);
        ctx.lineTo(cx, height * 0.08);
        ctx.stroke();
        ctx.strokeStyle = "#6b6f76";
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx - width * 0.28, height * 0.16);
        ctx.lineTo(cx + width * 0.28, height * 0.16);
        ctx.stroke();
        box(cx - 1.5, foot - base / 2 - 3, 3, 2.5, team, null);
    } else if (form === "vehicle" || form === "boat") {
        const lift = Math.max(1.5, height * 0.12);
        shadow(() => ctx.fillRect(1, 1, width - 1, height - 1), lift, lift);
        if (form === "vehicle") {
            // Wheels along both sides
            const wheel = Math.max(2, Math.round(width / 6));
            for (let x = 1.5; x + wheel <= width - 1; x += wheel + Math.max(1.5, wheel * 0.6)) {
                box(x, -0.5, wheel, 2.5, "#25262b", null);
                box(x, height - 2, wheel, 2.5, "#25262b", null);
            }
            box(0.5, 1.5, width - 1, height - 3, "#6f7457");
        } else {
            ctx.beginPath();
            ctx.moveTo(0.5, 1);
            ctx.lineTo(width * 0.78, 1);
            ctx.lineTo(width - 0.5, height / 2);
            ctx.lineTo(width * 0.78, height - 1);
            ctx.lineTo(0.5, height - 1);
            ctx.closePath();
            ctx.fillStyle = "#5c6168";
            ctx.fill();
            ctx.strokeStyle = OUTLINE;
            ctx.lineWidth = 0.75;
            ctx.stroke();
        }
        // The tarpaulin over the load, with ridges over its hoops
        const tx = width * 0.2;
        const tw = width * (form === "boat" ? 0.5 : 0.62);
        box(tx, 2.5, tw, height - 5, "#8a8060");
        ctx.strokeStyle = "rgba(40, 36, 24, 0.5)";
        ctx.lineWidth = 0.6;
        for (let i = 1; i < 4; i++) {
            ctx.beginPath();
            ctx.moveTo(tx + (tw * i) / 4, 3);
            ctx.lineTo(tx + (tw * i) / 4, height - 3);
            ctx.stroke();
        }
        box(1.5, 2.5, Math.max(2, width * 0.1), height - 5, team, null);
    } else if (form === "soldier") {
        shadow(() => {
            ctx.beginPath();
            ctx.ellipse(width / 2 + 2, height - 2.5, width * 0.35, 2, 0, 0, Math.PI * 2);
            ctx.fill();
        }, 0, 0);
        box(width * 0.28, height * 0.36, width * 0.44, height * 0.55, "#5d6350");
        box(width * 0.28, height * 0.36, width * 0.44, 2, team, null);
        ctx.beginPath();
        ctx.arc(width / 2, height * 0.22, width * 0.2, 0, Math.PI * 2);
        ctx.fillStyle = "#4a5040";
        ctx.fill();
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 0.75;
        ctx.stroke();
    } else {
        // An aircraft: fuselage and wings, its shadow well below it
        const plane = (fill, line) => {
            ctx.beginPath();
            ctx.moveTo(width / 2, 0.5);
            ctx.lineTo(width / 2 + 2, height * 0.35);
            ctx.lineTo(width - 0.5, height * 0.5);
            ctx.lineTo(width / 2 + 2, height * 0.6);
            ctx.lineTo(width / 2 + 1.5, height * 0.85);
            ctx.lineTo(width / 2 + 5, height - 0.5);
            ctx.lineTo(width / 2 - 5, height - 0.5);
            ctx.lineTo(width / 2 - 1.5, height * 0.85);
            ctx.lineTo(width / 2 - 2, height * 0.6);
            ctx.lineTo(0.5, height * 0.5);
            ctx.lineTo(width / 2 - 2, height * 0.35);
            ctx.closePath();
            ctx.fillStyle = fill;
            ctx.fill();
            if (line) {
                ctx.strokeStyle = line;
                ctx.lineWidth = 0.75;
                ctx.stroke();
            }
        };
        ctx.save();
        ctx.translate(margin * 0.8, margin * 0.8);
        ctx.scale(0.9, 0.9);
        plane(SHADOW, null);
        ctx.restore();
        plane("#7b8088", OUTLINE);
        box(width * 0.2, height * 0.47, width * 0.12, 2, team, null);
        box(width * 0.68, height * 0.47, width * 0.12, 2, team, null);
    }
    return PIXI.Texture.from({ resource: canvas, resolution: STAND_IN_RESOLUTION }, true);
}
