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
import { DEFAULT_TILE_SIZE } from "../map/TileMap.js";
import { STANDING_LAYER } from "../rendering/StandingLayerSystem.js";
import { AtlasSprite } from "../rendering/AtlasSprite.js";
import { headingOfFacing } from "../rendering/atlasManifest.js";
import { extractFriendlyBuildingFootprints } from "../ecs/building/placementRules.js";
import {
    CIVILIAN_BUILD_RADIUS_TILES,
    CIVILIAN_PLAYER_FACTION,
    evaluateCivilianBuildingPlacement,
    resolveCivilianBuildingSpec
} from "../game/civilianBuildRules.js";
import { isTownPlotBuildable } from "../game/townPlotRules.js";
import { initTownResidents } from "../game/townspeople.js";

const RURAL_SETS = Object.freeze({
    temperate: Object.freeze(["n-1950-windmill", "n-1950-village-barn", "n-1950-chalet", "n-1950-alpine-terrace-1"]),
    desert: Object.freeze(["n-1950-windmill", "n-1950-desert-house-1", "n-1950-desert-house-2", "n-1950-desert-house-3"]),
    winter: Object.freeze(["n-1950-windmill", "n-1950-chalet-snow", "n-1950-alpine-terrace-1-snow", "n-1950-alpine-terrace-2-snow"])
});

const COASTAL_ASSETS = Object.freeze(["n-1950-lighthouse", "n-1950-boat-shed"]);

function makeRng(seed) {
    let s = (Math.trunc(Number(seed)) >>> 0) || 1;
    return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 0x100000000;
    };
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
        if (!isTownPlotBuildable(tileMap, x, y, w, h, { role: def.role, startPositions, minStartDist: 18 })) continue;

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
        const entries = Array.isArray(town?.layout?.buildings) ? town.layout.buildings : [];
        if (!Array.isArray(town.buildingIds)) town.buildingIds = [];
        const squarePos = town.squarePos || town.layout?.center || { x: town.x, y: town.y };
        const kept = [];
        let pruned = false;
        for (const entry of entries) {
            const def = CIVILIAN_BUILDING_CATALOG[entry.buildingType];
            if (!def) {
                pruned = true;
                continue;
            }
            const w = entry.w || def.sizeTiles[0];
            const h = entry.h || def.sizeTiles[1];
            if (!isTownPlotBuildable(tileMap, entry.x, entry.y, w, h, {
                role: entry.role || def.role,
                squarePos,
                startPositions,
                minStartDist: 8
            })) {
                pruned = true;
                continue;
            }
            const entity = createCivilianEntity({
                world,
                tileMap,
                entityFactory,
                entry: { ...entry, w, h, health: entry.health || def.health || 250 },
                townId: town.id
            });
            entry.entityId = entity.id;
            kept.push(entry);
            town.buildingIds.push(entity.id);
            townBuildingIds.push(entity.id);
        }
        if (town?.layout && Array.isArray(town.layout.buildings) && pruned) {
            town.layout.buildings = kept;
            if (town.residents) initTownResidents(town, { seed: town.seed || 1, tileMap, allTowns: towns });
        }
    }

    for (const entry of ruralAssets || []) {
        if (!isTownPlotBuildable(tileMap, entry.x, entry.y, entry.w, entry.h, {
            role: entry.role,
            startPositions,
            minStartDist: 10
        })) {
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

function civilianFootprints(world, playerId, tileSize) {
    return extractFriendlyBuildingFootprints(world, playerId, tileSize, null, CIVILIAN_BUILD_RADIUS_TILES);
}

function otherFootprints(world, playerId, tileSize) {
    const out = [];
    for (const entity of world.entities || []) {
        if (!entity?.active || entity.destroyed) continue;
        const b = entity.getComponent(BuildingComponent);
        if (!b || (b.playerId ?? b.faction) === playerId) continue;
        const width = Math.max(1, Math.round((b.footprintWidth || tileSize) / tileSize));
        const height = Math.max(1, Math.round((b.footprintHeight || tileSize) / tileSize));
        const t = entity.getComponent(TransformComponent);
        if (!t) continue;
        out.push({
            tx: Math.floor(t.x / tileSize - width / 2 + 0.0001),
            ty: Math.floor(t.y / tileSize - height / 2 + 0.0001),
            width,
            height,
            owner: b.playerId && b.playerId !== NEUTRAL_FACTION ? b.playerId : "neutral"
        });
    }
    return out;
}

/**
 * Place one building for a civilian player. Validates the spawn-point and
 * build-radius rules, then spawns the player-owned building. Returns
 * `{ ok, reason, message, entity }`.
 */
export function placeCivilianPlayerBuilding({
    world,
    tileMap,
    entityFactory = null,
    match = null,
    playerId,
    buildingType = "home",
    tx,
    ty,
    team = null,
    colorIndex = null
} = {}) {
    const tileSize = tileMap.tileSize || DEFAULT_TILE_SIZE;
    const record = match?.civilianPlayers?.[playerId] || null;
    const spec = resolveCivilianBuildingSpec(buildingType);
    if (!spec.spriteId) return { ok: false, reason: "unknown-building", message: "Unknown building." };
    const check = evaluateCivilianBuildingPlacement({
        tileMap,
        tx,
        ty,
        width: spec.width,
        height: spec.height,
        role: spec.role,
        buildingId: spec.spriteId,
        spawnPoint: record?.spawnPoint ?? null,
        friendlyBuildings: civilianFootprints(world, playerId, tileSize),
        otherBuildings: otherFootprints(world, playerId, tileSize)
    });
    if (!check.valid) return { ok: false, reason: check.reason, message: check.message };
    const entity = createCivilianBuildingEntity({
        world,
        tileMap,
        entityFactory,
        entry: { buildingType: spec.spriteId, role: spec.role, x: tx, y: ty, w: spec.width, h: spec.height, health: spec.health },
        ownerSide: playerId,
        faction: CIVILIAN_PLAYER_FACTION,
        team,
        colorIndex
    });
    return { ok: true, reason: "ok", entity };
}

/**
 * Give a civilian player their founding hall at their assigned skirmish start
 * slot and record the spawn point that confines all later building.
 */
export function spawnCivilianPlayerStart({
    world,
    tileMap,
    entityFactory = null,
    match = null,
    player,
    startPosition,
    climate = "temperate"
} = {}) {
    if (!world || !tileMap || !player || !startPosition) return { ok: false, reason: "no-spawn-point" };
    const spawnPoint = { x: startPosition.x, y: startPosition.y };
    if (match) {
        if (!match.civilianPlayers) match.civilianPlayers = {};
        match.civilianPlayers[player.id] = {
            playerId: player.id,
            townId: `civ-${player.id}`,
            spawnPoint,
            step: "village"
        };
    }
    const hall = climate === "winter" ? "n-1950-village-hall-snow" : "n-1950-village-hall";
    const spec = resolveCivilianBuildingSpec(CIVILIAN_BUILDING_CATALOG[hall] ? hall : "town-hall");
    let tx = Math.floor(spawnPoint.x - spec.width / 2);
    let ty = Math.floor(spawnPoint.y - spec.height / 2);
    if (!isTownPlotBuildable(tileMap, tx, ty, spec.width, spec.height, { role: spec.role })) {
        let found = false;
        for (let r = 1; r <= 8 && !found; r++) {
            for (let dy = -r; dy <= r && !found; dy++) {
                for (let dx = -r; dx <= r && !found; dx++) {
                    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                    const cx = tx + dx;
                    const cy = ty + dy;
                    if (isTownPlotBuildable(tileMap, cx, cy, spec.width, spec.height, { role: spec.role })) {
                        tx = cx;
                        ty = cy;
                        spawnPoint.x = cx + spec.width / 2;
                        spawnPoint.y = cy + spec.height / 2;
                        if (match?.civilianPlayers?.[player.id]) {
                            match.civilianPlayers[player.id].spawnPoint = { ...spawnPoint };
                        }
                        found = true;
                    }
                }
            }
        }
    }
    const entity = createCivilianBuildingEntity({
        world,
        tileMap,
        entityFactory,
        entry: { buildingType: spec.spriteId, role: spec.role, x: tx, y: ty, w: spec.width, h: spec.height, health: spec.health },
        ownerSide: player.id,
        faction: CIVILIAN_PLAYER_FACTION,
        team: player.team ?? null,
        colorIndex: Number.isInteger(player.colorIndex) ? player.colorIndex : null
    });
    const hq = entity.getComponent(BuildingComponent);
    hq.isHeadquarters = true;
    hq.buildRadiusTiles = CIVILIAN_BUILD_RADIUS_TILES;
    return { ok: true, entity, spawnPoint, faction: CIVILIAN_PLAYER_FACTION };
}
