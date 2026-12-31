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
