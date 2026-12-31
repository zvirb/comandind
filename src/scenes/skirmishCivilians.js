/**
 * Deterministic rural civilian asset placement and ECS spawning for skirmish
 * maps (neutral towns + countryside homesteads, windmills, barns and coastal
 * lighthouses/boat sheds).
 */

import * as PIXI from "pixi.js";
import { NEUTRAL_FACTION } from "../data/gameData.js";
import {
    BuildingComponent,
    HealthComponent,
    SelectableComponent,
    SpriteComponent,
    TransformComponent
} from "../ecs/Component.js";
import { CIVILIAN_BUILDING_CATALOG } from "../mapgen/civilianBuildingCatalog.js";
import { DEFAULT_TILE_SIZE, TERRAIN } from "../map/TileMap.js";
import { STANDING_LAYER } from "../rendering/StandingLayerSystem.js";
import { AtlasSprite } from "../rendering/AtlasSprite.js";
import { headingOfFacing } from "../rendering/atlasManifest.js";

const RURAL_SETS = Object.freeze({
    temperate: Object.freeze(["n-1950-windmill", "n-1950-village-barn", "n-1950-chalet", "n-1950-alpine-terrace-1"]),
    desert: Object.freeze(["n-1950-windmill", "n-1950-desert-house-1", "n-1950-desert-house-2", "n-1950-desert-house-3"]),
    winter: Object.freeze(["n-1950-windmill", "n-1950-chalet-snow", "n-1950-alpine-terrace-1-snow", "n-1950-alpine-terrace-2-snow"])
});

const COASTAL_ASSETS = Object.freeze(["n-1950-lighthouse", "n-1950-boat-shed"]);
const BLOCKED_TERRAIN = new Set([TERRAIN.WATER, TERRAIN.CLIFF, TERRAIN.ROAD, TERRAIN.BRIDGE, TERRAIN.CRYSTAL]);

function makeRng(seed) {
    let s = (Math.trunc(Number(seed)) >>> 0) || 1;
    return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

function isFootprintClear(tileMap, x, y, w, h, { startPositions = [], minStartDist = 8 } = {}) {
    if (!tileMap) return false;
    for (let dy = 0; dy < h; dy++) {
        for (let dx = 0; dx < w; dx++) {
            const tx = x + dx;
            const ty = y + dy;
            if (!tileMap.inBounds(tx, ty)) return false;
            if (BLOCKED_TERRAIN.has(tileMap.getTerrain(tx, ty))) return false;
            if (tileMap.getBuildingAt(tx, ty) !== 0) return false;
        }
    }
    const cx = x + w / 2;
    const cy = y + h / 2;
    for (const s of startPositions || []) {
        if (Math.hypot(cx - s.x, cy - s.y) < minStartDist) return false;
    }
    return true;
}

/**
 * Deterministically pick countryside spots for standalone rural civilian assets
 * (windmills, barns, homesteads, and coastal lighthouses/boat sheds on sea maps).
 */
export function placeRuralCivilianAssets({
    tileMap,
    towns = [],
    startPositions = [],
    climate = "temperate",
    seed = 1,
    hasSea = false
} = {}) {
    if (!tileMap) return [];
    const width = tileMap.width || 128;
    const height = tileMap.height || 128;
    const pool = RURAL_SETS[climate] || RURAL_SETS.temperate;
    const targetCount = Math.max(4, Math.min(12, Math.round((width * height) / 4000)));
    const rng = makeRng((Math.trunc(Number(seed)) >>> 0) ^ 0x5a17e1);
    const margin = 4;
    const assets = [];

    const maxAttempts = targetCount * 40;
    for (let attempt = 0; attempt < maxAttempts && assets.length < targetCount; attempt++) {
        const useCoastal = hasSea && assets.length < 2;
        const list = useCoastal ? COASTAL_ASSETS : pool;
        const buildingType = list[Math.floor(rng() * list.length)];
        const def = CIVILIAN_BUILDING_CATALOG[buildingType];
        if (!def) continue;
        const [w, h] = def.sizeTiles;
        const x = margin + Math.floor(rng() * Math.max(1, width - margin * 2 - w));
        const y = margin + Math.floor(rng() * Math.max(1, height - margin * 2 - h));
        if (towns.some((t) => Math.hypot(x + w / 2 - t.x, y + h / 2 - t.y) < 12)) continue;
        if (assets.some((a) => Math.hypot(x - a.x, y - a.y) < 8)) continue;
        if (!isFootprintClear(tileMap, x, y, w, h, { startPositions, minStartDist: 18 })) continue;

        assets.push({
            id: `rural-${assets.length + 1}`,
            buildingType,
            role: def.role,
            category: def.category,
            x,
            y,
            w,
            h,
            health: def.health || 250
        });
    }

    return assets;
}

export function createCivilianBuildingEntity({
    world,
    tileMap,
    entityFactory = null,
    entry,
    townId = null,
    ownerSide = NEUTRAL_FACTION,
    faction = NEUTRAL_FACTION,
    team = null,
    colorIndex = null
}) {
    const tileSize = tileMap.tileSize || DEFAULT_TILE_SIZE;
    const w = entry.w || 2;
    const h = entry.h || 2;
    const cx = (entry.x + w / 2) * tileSize;
    const cy = (entry.y + h / 2) * tileSize;
    const entity = world.createEntity();

    entity.addComponent(new TransformComponent(cx, cy));
    entity.addComponent(new HealthComponent(entry.health || 250, "wood"));
    const building = new BuildingComponent(entry.buildingType, faction, 0, ownerSide, team, colorIndex);
    building.constructing = false;
    building.width = w;
    building.height = h;
    building.footprintWidth = w * tileSize;
    building.footprintHeight = h * tileSize;
    building.blocksGround = true;
    building.flat = false;
    building.lit = entry.lit !== false;
    building.tileX = entry.x;
    building.tileY = entry.y;
    building.isCivilian = true;
    building.civilianRole = entry.role || "home";
    building.townId = townId;
    entity.addComponent(building);
    entity.addComponent(new SelectableComponent(Math.max(w, h) * tileSize * 0.45));

    if (entityFactory && !entityFactory.headless && typeof document !== "undefined") {
        const sprite = typeof entityFactory.createDisplayObject === "function"
            ? entityFactory.createDisplayObject("building", entry.buildingType, faction)
            : (entityFactory.textureAtlasManager?.createAnimatedSprite?.(entry.buildingType, "lit")
                ?? (entityFactory.gameData?.getPlaceholderTexture
                    ? new PIXI.Sprite({ texture: entityFactory.gameData.getPlaceholderTexture("building", entry.buildingType, faction), roundPixels: true })
                    : null));
        if (sprite) {
            const anchor = entityFactory.anchorFor?.(sprite) ?? { x: 0.5, y: 0.5 };
            const spriteComp = new SpriteComponent(sprite, anchor, STANDING_LAYER);
            if (sprite instanceof AtlasSprite && sprite.spriteDef?.facings > 1) {
                spriteComp.heading = headingOfFacing(0, sprite.spriteDef.facings);
                sprite.setFacingIndex?.(0);
            }
            entity.addComponent(spriteComp);
        }
    }

    world.refreshEntity?.(entity);
    if (typeof tileMap.setBuildingOccupancy === "function") {
        tileMap.setBuildingOccupancy(entity.id, entry.x, entry.y, w, h);
    }
    return entity;
}

const createCivilianEntity = createCivilianBuildingEntity;

/**
 * Spawn neutral town layout buildings and standalone rural civilian assets into
 * the live ECS world, marking `tileMap` footprints and updating `town.buildingIds`.
 */
export function spawnSkirmishCivilianAssets({
    world,
    tileMap,
    entityFactory = null,
    towns = [],
    ruralAssets = [],
    startPositions = []
} = {}) {
    const townBuildingIds = [];
    const ruralBuildingIds = [];
    if (!world || !tileMap) {
        return { townBuildingIds, ruralBuildingIds, totalSpawned: 0 };
    }

    for (const town of towns || []) {
        const entries = town?.layout?.buildings || [];
        if (!Array.isArray(town.buildingIds)) town.buildingIds = [];
        for (const entry of entries) {
            const def = CIVILIAN_BUILDING_CATALOG[entry.buildingType];
            if (!def) continue;
            const w = entry.w || def.sizeTiles[0];
            const h = entry.h || def.sizeTiles[1];
            if (!isFootprintClear(tileMap, entry.x, entry.y, w, h, { startPositions, minStartDist: 8 })) {
                continue;
            }
            const entity = createCivilianEntity({
                world,
                tileMap,
                entityFactory,
                entry: { ...entry, w, h, health: entry.health || def.health || 250 },
                townId: town.id
            });
            town.buildingIds.push(entity.id);
            townBuildingIds.push(entity.id);
        }
    }

    for (const entry of ruralAssets || []) {
        if (!isFootprintClear(tileMap, entry.x, entry.y, entry.w, entry.h, { startPositions, minStartDist: 10 })) {
            continue;
        }
        const entity = createCivilianEntity({ world, tileMap, entityFactory, entry, townId: null });
        ruralBuildingIds.push(entity.id);
    }

    return {
        townBuildingIds,
        ruralBuildingIds,
        totalSpawned: townBuildingIds.length + ruralBuildingIds.length
    };
}
