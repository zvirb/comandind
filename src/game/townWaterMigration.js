/**
 * Saved-match migration removing town/civilian houses standing on or touching
 * water and relocating their residents onto houses on dry land (TW58).
 *
 * Pure deterministic ESM: no PIXI, DOM, `.json` imports, or `Math.random`
 * (Node v20 headless worker safe).
 */

import { NEUTRAL_FACTION } from "../data/gameData.js";
import {
    BuildingComponent,
    HealthComponent,
    SelectableComponent,
    TransformComponent,
    UnitComponent
} from "../ecs/Component.js";
import { CIVILIAN_BUILDING_CATALOG } from "../mapgen/civilianBuildingCatalog.js";
import { DEFAULT_TILE_SIZE, TERRAIN } from "../map/TileMap.js";
import { findValidBuildSite } from "./townBuilder.js";
import { isPlotOnOrTouchingWater, isTownPlotBuildable } from "./townPlotRules.js";
import { HOUSING_CAPACITY, housingCapacityOf, totalPopulation } from "./townPopulation.js";

const TIER_UPGRADES = ["home", "flats", "high-block"];

const WATERFRONT_BUILDING_RE = /(^|-)(fishing-boat|fishing-boats|boat-shed|boathouse|quay|pier|slipway|lighthouse|ferry|harbour|dock|bridge|canal|lock|weir|watermill)(-|$)/i;

function isWaterfrontEntry(b) {
    if (!b) return false;
    return Boolean(
        b.isHarbour
        || b.role === "harbour"
        || b.civilianRole === "harbour"
        || WATERFRONT_BUILDING_RE.test(b.buildingType || "")
        || CIVILIAN_BUILDING_CATALOG[b.buildingType]?.role === "harbour"
    );
}

function isCivilianBuildingComponent(b, entity = null) {
    if (!b) return false;
    if (b.missionTag || entity?.missionTag) return false;
    if (isWaterfrontEntry(b)) return false;
    return b.isCivilian === true
        || b.townId != null
        || b.faction === "civilian"
        || (b.faction === NEUTRAL_FACTION && Boolean(CIVILIAN_BUILDING_CATALOG[b.buildingType]));
}

function buildingRectFromComponent(b, entity, tileSize) {
    const w = Math.max(1, Math.round(b.width || (b.footprintWidth ? b.footprintWidth / tileSize : 2)));
    const h = Math.max(1, Math.round(b.height || (b.footprintHeight ? b.footprintHeight / tileSize : 2)));
    if (Number.isInteger(b.tileX) && Number.isInteger(b.tileY)) {
        return { tx: b.tileX, ty: b.tileY, w, h };
    }
    const t = entity.getComponent?.(TransformComponent);
    if (!t) return null;
    return {
        tx: Math.floor(t.x / tileSize - w / 2 + 0.0001),
        ty: Math.floor(t.y / tileSize - h / 2 + 0.0001),
        w,
        h
    };
}

function clearOccupancyEverywhere(maps, entityId) {
    for (const tm of maps) {
        tm.clearBuildingOccupancy?.(entityId);
        const grid = tm.buildingGrid;
        if (!grid) continue;
        let cleared = false;
        for (let i = 0; i < grid.length; i++) {
            if (grid[i] === entityId) {
                grid[i] = 0;
                cleared = true;
            }
        }
        if (cleared) tm._occupancyVersion = (tm._occupancyVersion || 0) + 1;
    }
}

function isHomeEntry(b) {
    return Boolean(b) && (b.health === undefined || b.health > 0) && (b.category === "homes" || b.role === "home" || b.role === "tent");
}

function findDryFallbackTile(tileMap, originX, originY) {
    const ox = Math.round(originX);
    const oy = Math.round(originY);
    const isDry = (tx, ty) => {
        if (!tileMap.inBounds(tx, ty)) return false;
        const t = tileMap.getTerrain(tx, ty);
        return t !== TERRAIN.WATER && t !== TERRAIN.SHORE && t !== TERRAIN.CLIFF;
    };
    if (isDry(ox, oy)) return { x: ox + 0.5, y: oy + 0.5 };
    const maxR = Math.max(tileMap.width, tileMap.height);
    for (let r = 1; r <= maxR; r++) {
        for (let dy = -r; dy <= r; dy++) {
            for (let dx = -r; dx <= r; dx++) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                if (isDry(ox + dx, oy + dy)) {
                    return { x: ox + dx + 0.5, y: oy + dy + 0.5 };
                }
            }
        }
    }
    return { x: ox + 0.5, y: oy + 0.5 };
}

function spawnHeadlessDryHomeEntity(world, maps, town, entry) {
    if (!world || typeof world.createEntity !== "function") return null;
    const activeMap = maps[0];
    const tileSize = activeMap.tileSize || DEFAULT_TILE_SIZE;
    const w = entry.w || 2;
    const h = entry.h || 2;
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent((entry.x + w / 2) * tileSize, (entry.y + h / 2) * tileSize));
    entity.addComponent(new HealthComponent(entry.health || 240, "wood"));
    const building = new BuildingComponent(entry.buildingType || "n-1950-chalet", NEUTRAL_FACTION, 0, NEUTRAL_FACTION, null, null);
    building.constructing = false;
    building.width = w;
    building.height = h;
    building.footprintWidth = w * tileSize;
    building.footprintHeight = h * tileSize;
    building.blocksGround = true;
    building.flat = false;
    building.lit = true;
    building.tileX = entry.x;
    building.tileY = entry.y;
    building.isCivilian = true;
    building.civilianRole = "home";
    building.townId = town.id ?? null;
    entity.addComponent(building);
    entity.addComponent(new SelectableComponent(Math.max(w, h) * tileSize * 0.45));
    world.refreshEntity?.(entity);
    for (const tm of maps) {
        tm.setBuildingOccupancy?.(entity.id, entry.x, entry.y, w, h);
    }
    return entity;
}

/**
 * Remove any civilian/town buildings standing on or touching water from `world`,
 * `tileMap`, `extraTileMaps`, and `match.neutralTowns`, then move displaced
 * residents onto houses on dry land while preserving population counts.
 */
export function evacuateWaterTownBuildings({
    world = null,
    match = null,
    tileMap = null,
    extraTileMaps = []
} = {}) {
    const maps = [tileMap, ...(Array.isArray(extraTileMaps) ? extraTileMaps : [])].filter(Boolean);
    const activeMap = maps[0];
    if (!activeMap) return { removedBuildings: 0, movedPeople: 0, upgradedHomes: 0 };

    const tileSize = activeMap.tileSize || DEFAULT_TILE_SIZE;
    const removedEntityIds = new Set();
    const removedRects = [];
    let removedBuildings = 0;
    let movedPeople = 0;
    let upgradedHomes = 0;

    // 1. Remove civilian/town ECS building entities standing on or touching water
    if (world?.entities) {
        for (const entity of [...world.entities]) {
            if (!entity?.active || entity.destroyed) continue;
            const b = entity.getComponent?.(BuildingComponent);
            if (!isCivilianBuildingComponent(b, entity)) continue;
            const rect = buildingRectFromComponent(b, entity, tileSize);
            if (!rect) continue;
            if (!isPlotOnOrTouchingWater(activeMap, rect.tx, rect.ty, rect.w, rect.h)) continue;
            clearOccupancyEverywhere(maps, entity.id);
            removedEntityIds.add(entity.id);
            removedRects.push({ townId: b.townId ?? null, x: rect.tx, y: rect.ty, w: rect.w, h: rect.h });
            world.removeEntity(entity);
            removedBuildings++;
        }
        if (removedBuildings > 0) world.cleanupEntities?.();
    }

    const towns = Array.isArray(match?.neutralTowns) ? match.neutralTowns : [];
    const townMeta = new Map();

    // 2. Prune matching entries (and any water-standing layout entries / activeSites / ruins) from neutralTowns
    for (const town of towns) {
        if (!town) continue;
        if (Array.isArray(town.buildingIds)) {
            town.buildingIds = town.buildingIds.filter((id) => !removedEntityIds.has(id));
        }
        const prevCap = housingCapacityOf(town);
        const popNeeded = town.populationState ? totalPopulation(town.populationState) : 0;
        const buildings = Array.isArray(town.layout?.buildings) ? town.layout.buildings : [];
        const surviving = [];
        let removedFromTown = 0;
        let removedHomeFromTown = false;

        for (const b of buildings) {
            if (!b) continue;
            const bw = b.w || 2;
            const bh = b.h || 2;
            const isRemovedEntity = b.entityId != null && removedEntityIds.has(b.entityId);
            const inWater = !isWaterfrontEntry(b) && isPlotOnOrTouchingWater(activeMap, b.x, b.y, bw, bh);
            if (isRemovedEntity || inWater) {
                removedFromTown++;
                if (isHomeEntry(b)) removedHomeFromTown = true;
                removedRects.push({ townId: town.id ?? null, x: Math.floor(b.x), y: Math.floor(b.y), w: bw, h: bh });
                if (!isRemovedEntity) removedBuildings++;
                continue;
            }
            surviving.push(b);
        }
        if (town.layout && Array.isArray(town.layout.buildings)) {
            town.layout.buildings = surviving;
        }
        if (town.builderState) {
            const site = town.builderState.activeSite;
            if (site && isPlotOnOrTouchingWater(activeMap, site.x, site.y, site.w || 2, site.h || 2)) {
                town.builderState.activeSite = null;
                town.builderState.currentBuild = "None";
                town.builderState.pausedReason = null;
            }
            if (Array.isArray(town.builderState.ruins)) {
                town.builderState.ruins = town.builderState.ruins.filter((r) => (
                    !r || r.x == null || r.y == null || !isPlotOnOrTouchingWater(activeMap, r.x, r.y, 2, 2)
                ));
            }
        }
        townMeta.set(town, { prevCap, popNeeded, removedFromTown, removedHomeFromTown });
    }

    const isOnRemovedOrWater = (wx, wy, townId) => {
        if (!Number.isFinite(wx) || !Number.isFinite(wy)) return true;
        const tx = Math.floor(wx);
        const ty = Math.floor(wy);
        if (!activeMap.inBounds(tx, ty)) return true;
        const t = activeMap.getTerrain(tx, ty);
        if (t === TERRAIN.WATER || t === TERRAIN.SHORE || t === TERRAIN.CLIFF) return true;
        return removedRects.some((r) => (
            (!r.townId || !townId || r.townId === townId)
            && tx >= r.x && tx < r.x + r.w
            && ty >= r.y && ty < r.y + r.h
        ));
    };

    const allLandHomes = [];
    for (const town of towns) {
        if (!town?.layout?.buildings) continue;
        for (const b of town.layout.buildings) {
            if (isHomeEntry(b)) allLandHomes.push(b);
        }
    }

    // 3. Ensure land housing fits displaced residents and relocate people off water
    for (const town of towns) {
        if (!town) continue;
        const meta = townMeta.get(town) || { prevCap: 0, popNeeded: 0, removedFromTown: 0, removedHomeFromTown: false };
        const surviving = Array.isArray(town.layout?.buildings) ? town.layout.buildings : [];
        let homes = surviving.filter(isHomeEntry);

        if (meta.removedFromTown > 0 && homes.length === 0) {
            const spot = findValidBuildSite(town, "home", { tileMap: activeMap });
            if (spot && isTownPlotBuildable(activeMap, spot.x, spot.y, spot.w, spot.h, { role: "home", squarePos: town.squarePos || { x: town.x, y: town.y } })) {
                const entry = {
                    id: `${town.id || "town"}-evac-home-1`,
                    buildingType: "n-1950-chalet",
                    role: "home",
                    category: "homes",
                    x: spot.x,
                    y: spot.y,
                    w: spot.w,
                    h: spot.h,
                    health: 240,
                    maxHealth: 240,
                    lit: true
                };
                const entity = spawnHeadlessDryHomeEntity(world, maps, town, entry);
                if (entity) {
                    entry.entityId = entity.id;
                    if (!Array.isArray(town.buildingIds)) town.buildingIds = [];
                    town.buildingIds.push(entity.id);
                }
                if (!town.layout) town.layout = { buildings: [] };
                if (!Array.isArray(town.layout.buildings)) town.layout.buildings = [];
                town.layout.buildings.push(entry);
                homes = [entry];
                allLandHomes.push(entry);
            }
        }

        const targetCap = Math.max(meta.popNeeded, meta.removedHomeFromTown ? meta.prevCap : 0);
        if (meta.removedFromTown > 0 && homes.length > 0 && targetCap > housingCapacityOf(town)) {
            for (const stepTier of TIER_UPGRADES.slice(1)) {
                if (housingCapacityOf(town) >= targetCap) break;
                for (const h of homes) {
                    if (housingCapacityOf(town) >= targetCap) break;
                    const curIdx = TIER_UPGRADES.indexOf(h.housingTier || "home");
                    if (curIdx < TIER_UPGRADES.indexOf(stepTier)) {
                        h.housingTier = stepTier;
                        h.storeys = stepTier === "high-block" ? 4 : 2;
                        h.housingCapacity = HOUSING_CAPACITY[stepTier];
                        upgradedHomes++;
                    }
                }
            }
            if (housingCapacityOf(town) < targetCap) {
                const extra = targetCap - housingCapacityOf(town);
                const first = homes[0];
                const cur = HOUSING_CAPACITY[first.housingTier || first.buildingType] || first.housingCapacity || HOUSING_CAPACITY.home;
                first.housingCapacity = cur + extra;
                if (first.housingTier) delete first.housingTier;
                upgradedHomes++;
            }
        }

        const targetHomes = homes.length > 0 ? homes : allLandHomes;
        const targetBuildings = targetHomes.length > 0 ? targetHomes : surviving;
        const fallback = findDryFallbackTile(activeMap, town.squarePos?.x ?? town.x ?? 0, town.squarePos?.y ?? town.y ?? 0);

        if (Array.isArray(town.residents?.people)) {
            for (let i = 0; i < town.residents.people.length; i++) {
                const p = town.residents.people[i];
                if (!p) continue;
                const homeTarget = targetHomes.length > 0 ? targetHomes[i % targetHomes.length] : null;
                const destTarget = targetBuildings.length > 0 ? targetBuildings[(i + 1) % targetBuildings.length] : homeTarget;
                const hx = homeTarget ? homeTarget.x + (homeTarget.w || 2) * 0.5 : fallback.x;
                const hy = homeTarget ? homeTarget.y + (homeTarget.h || 2) * 0.5 : fallback.y;
                const dx = destTarget ? destTarget.x + (destTarget.w || 2) * 0.5 : hx;
                const dy = destTarget ? destTarget.y + (destTarget.h || 2) * 0.5 : hy;

                if (isOnRemovedOrWater(p.homeX, p.homeY, town.id)) {
                    p.homeX = hx;
                    p.homeY = hy;
                    p.x = hx;
                    p.y = hy;
                    movedPeople++;
                } else if (isOnRemovedOrWater(p.x, p.y, town.id)) {
                    p.x = p.homeX;
                    p.y = p.homeY;
                    movedPeople++;
                }
                if (isOnRemovedOrWater(p.destX, p.destY, town.id)) {
                    p.destX = dx;
                    p.destY = dy;
                }
            }
        }
    }

    // 4. Relocate any saved ambient townTraffic vehicles sitting on water/shore
    if (match?.townTraffic?.byTown) {
        for (const [tid, st] of Object.entries(match.townTraffic.byTown)) {
            if (!st) continue;
            delete st._clampedTerrainVer;
            if (!Array.isArray(st.vehicles)) continue;
            const town = towns.find((t) => t && t.id === tid);
            const fallback = findDryFallbackTile(
                activeMap,
                town?.squarePos?.x ?? town?.x ?? activeMap.width / 2,
                town?.squarePos?.y ?? town?.y ?? activeMap.height / 2
            );
            for (const v of st.vehicles) {
                if (!v) continue;
                const tx = Math.floor(v.x);
                const ty = Math.floor(v.y);
                if (!activeMap.inBounds(tx, ty)
                    || activeMap.getTerrain(tx, ty) === TERRAIN.WATER
                    || activeMap.getTerrain(tx, ty) === TERRAIN.SHORE
                    || activeMap.getTerrain(tx, ty) === TERRAIN.CLIFF) {
                    v.x = Math.round(fallback.x * 100) / 100;
                    v.y = Math.round(fallback.y * 100) / 100;
                    movedPeople++;
                }
            }
        }
    }

    // 5. Relocate any neutral civilian UnitComponent standing on water/shore
    if (world?.entities && removedBuildings > 0) {
        const dryAnchor = allLandHomes.length > 0
            ? { x: allLandHomes[0].x + (allLandHomes[0].w || 2) * 0.5, y: allLandHomes[0].y + (allLandHomes[0].h || 2) * 0.5 }
            : findDryFallbackTile(activeMap, activeMap.width / 2, activeMap.height / 2);
        for (const entity of world.entities) {
            if (!entity?.active || entity.destroyed) continue;
            const u = entity.getComponent?.(UnitComponent);
            const t = entity.getComponent?.(TransformComponent);
            if (!u || !t || u.unitType !== "civilian") continue;
            const tx = Math.floor(t.x / tileSize);
            const ty = Math.floor(t.y / tileSize);
            if (!activeMap.inBounds(tx, ty) || activeMap.getTerrain(tx, ty) === TERRAIN.WATER || activeMap.getTerrain(tx, ty) === TERRAIN.SHORE) {
                t.x = dryAnchor.x * tileSize;
                t.y = dryAnchor.y * tileSize;
                movedPeople++;
            }
        }
    }

    return { removedBuildings, movedPeople, upgradedHomes };
}
