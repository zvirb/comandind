import * as PIXI from "pixi.js";
import {
    DATA_BASE_PATH,
    DATA_FILES,
    NEUTRAL_FACTION,
    RESOURCE_ID,
    colorToHex,
    definitionsForFaction,
    normalizeDefinitions,
    parseColor,
    placeholderKey,
    placeholderShape
} from "../data/gameData.js";

/**
 * Loads unit, building, faction and rules data from `public/assets/data`
 * and draws coloured placeholder shapes for entities that have no art yet.
 *
 * Schema validation and hot reload come with row F08; atlas art with F09.
 */
export class GameDataLoader {
    constructor({ basePath = DATA_BASE_PATH, fetchFn } = {}) {
        this.basePath = basePath;
        this.fetchFn = fetchFn || ((url) => fetch(url));
        this.units = new Map();
        this.buildings = new Map();
        this.factions = new Map();
        this.rules = {};
        this.textures = new Map();
        this.loaded = false;
    }

    async loadGameData() {
        const results = await Promise.all(DATA_FILES.map(async (name) => {
            const url = `${this.basePath}/${name}.json`;
            const response = await this.fetchFn(url);
            if (!response.ok) {
                throw new Error(`Failed to load ${url}: HTTP ${response.status}`);
            }
            return [name, await response.json()];
        }));
        const raw = Object.fromEntries(results);

        this.units = normalizeDefinitions(raw.units);
        this.buildings = normalizeDefinitions(raw.buildings);
        this.factions = normalizeDefinitions(raw.factions);
        this.rules = raw.rules || {};
        this.loaded = true;
        return this;
    }

    getUnitInfo(unitId) {
        return this.units.get(unitId) || null;
    }

    getBuildingInfo(buildingId) {
        return this.buildings.get(buildingId) || null;
    }

    getResourceInfo() {
        return this.rules[RESOURCE_ID] || { id: RESOURCE_ID };
    }

    getAvailableUnits() {
        return [...this.units.values()];
    }

    getAvailableBuildings() {
        return [...this.buildings.values()];
    }

    getUnitsByFaction(factionId) {
        return definitionsForFaction(this.units, factionId);
    }

    getBuildingsByFaction(factionId) {
        return definitionsForFaction(this.buildings, factionId);
    }

    getFactionColor(factionId) {
        const faction = this.factions.get(factionId) || this.factions.get(NEUTRAL_FACTION);
        return parseColor(faction && faction.color);
    }

    getTileSize() {
        return this.rules.tileSize || 24;
    }

    /**
     * Placeholder texture for a unit, building or the resource, coloured by faction.
     * @param {"unit"|"building"|"resource"} kind
     */
    getPlaceholderTexture(kind, id, factionId = NEUTRAL_FACTION) {
        const key = placeholderKey(kind, id, factionId);
        if (this.textures.has(key)) return this.textures.get(key);

        let def;
        let color;
        if (kind === "resource") {
            def = { ...this.getResourceInfo(), id };
            color = parseColor(def.color);
        } else {
            def = (kind === "building" ? this.getBuildingInfo(id) : this.getUnitInfo(id)) || { id };
            color = this.getFactionColor(factionId);
        }

        const texture = drawPlaceholder(placeholderShape(kind, def, color, this.getTileSize()));
        this.textures.set(key, texture);
        return texture;
    }

    destroy() {
        for (const texture of this.textures.values()) {
            texture.destroy(true);
        }
        this.textures.clear();
    }
}

function drawPlaceholder({ shape, width, height, color, label }) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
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

    // Only buildings are big enough for a readable id label.
    if (width >= 40) {
        ctx.fillStyle = "#ffffff";
        ctx.font = "9px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, width / 2, height / 2, width - 4);
    }

    return PIXI.Texture.from(canvas);
}
