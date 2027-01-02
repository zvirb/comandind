/**
 * ECS system driving the deterministic day/night clock, tile light grid,
 * night visibility, off-road vehicle slowdown, and lit-place spotting (M16).
 *
 * Pure deterministic simulation logic: no DOM, PIXI, wall-clock timers, or
 * Math.random. Downstream systems (`B12`, `C12`, `M15`, `U14`) query
 * `world.getTileLight(tx, ty)` or `dayNight.getTileLight(tx, ty)`.
 */

import { System } from "./System.js";
import { BuildingComponent, TransformComponent, UnitComponent } from "./Component.js";
import { DEFAULT_SIM_TICK_HZ } from "../core/GameLoop.js";
import { FACTION_IDS, NEUTRAL_FACTION } from "../data/gameData.js";
import { VisibilityGrid } from "../fog/VisibilityGrid.js";
import { DEFAULT_TILE_SIZE, TERRAIN } from "../map/TileMap.js";
import {
    DAY_NIGHT_DEFAULTS,
    DEFAULT_TIME_OF_DAY,
    buildLightState,
    canFactionSeeEntity,
    collectLightSources,
    getDayNightClock,
    getTileLight as queryTileLight,
    isTileLit as queryTileLit,
    syncNightVisibility,
    vehicleSpeedMultiplier
} from "../game/dayNight.js";
import { isHiddenInSmoke } from "./combat/smoke.js";
import { sideOf } from "./combat/targeting.js";
import { stepBaseLights, workLightSpeedMultiplier } from "../game/baseLights.js";

function sourcesSignature(sources, ambientByte, tileMap = null) {
    const heightVer = tileMap?.terrainHeightVersion ?? 0;
    let sig = `${ambientByte}|${heightVer}|${sources.length}`;
    for (let i = 0; i < sources.length; i++) {
        const s = sources[i];
        sig += `|${s.key}:${s.tx},${s.ty},${s.radius},${s.elevation ?? 0},${Math.round(s.intensity * 100)}`;
    }
    return sig;
}

export class DayNightSystem extends System {
    constructor(world, {
        match = null,
        tileMap = null,
        rules = DAY_NIGHT_DEFAULTS,
        stepsPerSecond = DEFAULT_SIM_TICK_HZ,
        towns = [],
        factions = FACTION_IDS,
        overcast = false,
        moon = null
    } = {}) {
        super(world);
        // Runs before MovementSystem (1), PathfindingSystem (3), CombatSystem (3), and AISystem (4).
        this.priority = 0.5;
        this.requiredComponents = [TransformComponent];

        this.match = match;
        this.tileMap = tileMap;
        this.tileSize = tileMap?.tileSize ?? DEFAULT_TILE_SIZE;
        this.rules = rules ? { ...DAY_NIGHT_DEFAULTS, ...rules } : DAY_NIGHT_DEFAULTS;
        this.stepsPerSecond = stepsPerSecond;
        this.towns = Array.isArray(towns) ? towns.map((t) => ({ ...t })) : [];
        this.factions = [...factions];
        this.overcast = Boolean(overcast);
        this.moon = moon;
        this.extraLights = [];

        this.visibilityGrid = tileMap
            ? new VisibilityGrid(tileMap.width, tileMap.height, {
                tileMap,
                highGroundBonusTiles: this.rules?.highGroundBonusTiles ?? 1,
                highGroundMaxLevels: this.rules?.highGroundMaxLevels ?? undefined
            })
            : null;
        this.lightBytes = null;
        this.lightKindBytes = null;
        this.lastLightSig = null;
        this.observersByFaction = new Map();
        this.lighting = buildLightState({
            step: this.currentStep(),
            mode: this.currentMode(),
            stepsPerSecond: this.stepsPerSecond,
            width: tileMap?.width ?? 0,
            height: tileMap?.height ?? 0,
            tileSize: this.tileSize,
            entities: [],
            rules: this.rules,
            overcast: this.overcast,
            moon: this.moon,
            towns: this.towns,
            extraLights: this.extraLights,
            tileMap: this.tileMap
        });

        this.attachToWorld(world);
    }

    matchesEntity(entity) {
        return entity.hasComponent(TransformComponent)
            && (entity.hasComponent(UnitComponent) || entity.hasComponent(BuildingComponent));
    }

    attachToWorld(world) {
        if (!world) return;
        world.dayNight = this;
        world.getTileLight = (tx, ty) => this.getTileLight(tx, ty);
        world.getSpeedMultiplier = (entity, movement, transform) => this.getSpeedMultiplier(entity, movement, transform);
        world.getWorkSpeedMultiplier = (target, opts) => workLightSpeedMultiplier(this.world, this.match, target, { rules: this.rules, tileSize: this.tileSize, ...opts });
        world.canSeeEntity = (faction, target) => this.canSeeEntity(faction, target);
        world.canSeeTile = (faction, tx, ty) => this.visibilityGrid?.isTileVisible(faction, tx, ty) ?? true;
        world.hasExploredTile = (faction, tx, ty) => this.visibilityGrid?.isTileExplored(faction, tx, ty) ?? true;
    }

    currentStep() {
        const tick = Math.trunc(this.world?.tick ?? 0);
        const offset = Math.trunc(this.match?.timeOffsetSteps ?? 0);
        return Math.max(0, tick + offset);
    }

    currentMode() {
        return this.match?.timeOfDay || DEFAULT_TIME_OF_DAY;
    }

    getClock() {
        return this.lighting.clock;
    }

    getTileLight(tx, ty) {
        return queryTileLight(this.lighting, tx, ty);
    }

    isTileLit(tx, ty, threshold = undefined) {
        return queryTileLit(this.lighting, tx, ty, threshold);
    }

    setOvercast(overcast) {
        const next = Boolean(overcast);
        if (next === this.overcast) return;
        this.overcast = next;
        this.lastLightSig = null;
        this.refreshNow();
    }

    /** The share of their sight that everyone keeps in this weather (M15). */
    setWeatherSight(share) {
        if (share === (this.rules.weatherSight ?? 1)) return;
        this.rules = { ...this.rules, weatherSight: share };
        this.refreshNow();
    }

    setMoon(moon) {
        this.moon = moon;
        this.lastLightSig = null;
        this.refreshNow();
    }

    addExtraLight(light) {
        if (!light || light.id === undefined) return;
        const nowMs = this.world?.simTimeMs ?? 0;
        const expiresAtMs = light.expiresAtMs !== undefined
            ? light.expiresAtMs
            : (Number.isFinite(light.durationMs) ? nowMs + light.durationMs : null);
        this.removeExtraLight(light.id, false);
        this.extraLights.push({ ...light, expiresAtMs });
        this.lastLightSig = null;
        this.refreshLights();
    }

    removeExtraLight(id, refresh = true) {
        const idx = this.extraLights.findIndex((item) => item.id === id);
        if (idx < 0) return false;
        this.extraLights.splice(idx, 1);
        this.lastLightSig = null;
        if (refresh) this.refreshLights();
        return true;
    }

    pruneExtraLights() {
        const nowMs = this.world?.simTimeMs ?? 0;
        const before = this.extraLights.length;
        if (before === 0) return false;
        this.extraLights = this.extraLights.filter((item) => item.expiresAtMs === null || nowMs < item.expiresAtMs);
        return this.extraLights.length !== before;
    }

    getSpeedMultiplier(entity, _movement = null, transform = null) {
        const tr = transform ?? entity?.getComponent(TransformComponent);
        if (!tr) return 1;
        const convMult = this.world?.vehicleConversionSystem?.getVehicleSpeedMultiplier?.(entity, this.tileMap) ?? 1;
        const proneMult = this.world?.suppressionSystem?.getSpeedMultiplier?.(entity)
            ?? (entity?.getComponent?.(UnitComponent)?.isProne === true ? 0.45 : 1);
        const clock = this.lighting?.clock;
        if (!clock || clock.sunlight >= 1) return convMult * proneMult;
        const tx = Math.floor(tr.x / this.tileSize);
        const ty = Math.floor(tr.y / this.tileSize);
        const terrain = this.tileMap ? this.tileMap.getTerrain(tx, ty) : TERRAIN.GROUND;
        const tileLight = this.getTileLight(tx, ty);
        return vehicleSpeedMultiplier({
            entity,
            terrain,
            tileLight,
            clock,
            rules: this.rules
        }) * convMult * proneMult;
    }

    rebuildObservers() {
        this.observersByFaction.clear();
        for (const entity of this.entities) {
            if (!entity || !entity.active || entity.destroyed) continue;
            const owner = entity.getComponent(UnitComponent) ?? entity.getComponent(BuildingComponent);
            const faction = owner?.playerId ?? owner?.faction;
            if (!faction || faction === NEUTRAL_FACTION) continue;
            let list = this.observersByFaction.get(faction);
            if (!list) {
                list = [];
                this.observersByFaction.set(faction, list);
            }
            list.push(entity);
        }
    }

    canSeeEntity(faction, target) {
        if (this.world?.stealthSystem && !this.world.stealthSystem.canSideSeeTarget(faction, target)) {
            return false;
        }
        if (sideOf(target) !== faction && isHiddenInSmoke(this.world, target, this.entities, (entity) => sideOf(entity) === faction, this.tileSize)) return false;
        if (!this.visibilityGrid) return true;
        return canFactionSeeEntity({
            faction,
            target,
            visibilityGrid: this.visibilityGrid,
            lighting: this.lighting,
            observers: this.observersByFaction.get(faction) ?? [],
            tileSize: this.tileSize,
            simTimeMs: this.world?.simTimeMs ?? 0,
            rules: this.rules
        });
    }

    combinedTowns() {
        const out = [];
        const seen = new Set();
        for (const t of this.towns || []) {
            if (!t) continue;
            const key = t.id ?? `${t.tx ?? t.x},${t.ty ?? t.y}`;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push({
                ...t,
                lightsOn: t.lit !== false && t.lightsOn !== false,
                intensity: Number.isFinite(t.intensity)
                    ? t.intensity
                    : 0.9 * (Number.isFinite(t.lightFade) ? t.lightFade : 1)
            });
        }
        for (const t of this.match?.neutralTowns || []) {
            if (!t) continue;
            const key = t.id ?? `${t.x},${t.y}`;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push({
                id: t.id,
                tx: t.x,
                ty: t.y,
                radius: t.radius ?? (this.rules?.townLightMarginTiles ?? 4) + 2,
                faction: t.owner || t.faction || NEUTRAL_FACTION,
                lightsOn: t.lit !== false && t.lightsOn !== false,
                intensity: 0.9 * (Number.isFinite(t.lightFade) ? t.lightFade : 1)
            });
        }
        return out;
    }

    refreshLights() {
        const clock = getDayNightClock(this.currentStep(), {
            mode: this.currentMode(),
            stepsPerSecond: this.stepsPerSecond,
            rules: this.rules,
            overcast: this.overcast,
            moon: this.moon
        });

        if (clock.sunlight >= 1) {
            this.lighting = {
                clock,
                rules: this.rules,
                width: this.tileMap?.width ?? 0,
                height: this.tileMap?.height ?? 0,
                tileSize: this.tileSize,
                tileMap: this.tileMap,
                sources: [],
                lightBytes: null,
                lightKindBytes: null
            };
            this.lastLightSig = "day";
            return;
        }

        const towns = this.combinedTowns();
        const sources = collectLightSources(this.entities, {
            tileSize: this.tileSize,
            rules: this.rules,
            towns,
            extraLights: this.extraLights,
            tileMap: this.tileMap
        });
        const ambientByte = Math.round(clock.ambientLight * 255);
        const sig = sourcesSignature(sources, ambientByte, this.tileMap);
        if (sig === this.lastLightSig && this.lighting.lightBytes !== null) {
            this.lighting.clock = clock;
            this.lighting.sources = sources;
            return;
        }

        const width = this.tileMap?.width ?? 0;
        const height = this.tileMap?.height ?? 0;
        this.lighting = buildLightState({
            step: this.currentStep(),
            mode: this.currentMode(),
            stepsPerSecond: this.stepsPerSecond,
            width,
            height,
            tileSize: this.tileSize,
            entities: this.entities,
            rules: this.rules,
            overcast: this.overcast,
            moon: this.moon,
            towns,
            extraLights: this.extraLights,
            tileMap: this.tileMap,
            reuseBytes: this.lightBytes,
            reuseKindBytes: this.lightKindBytes
        });
        this.lightBytes = this.lighting.lightBytes;
        this.lightKindBytes = this.lighting.lightKindBytes;
        this.lastLightSig = sig;
    }

    refreshNow() {
        this.lastLightSig = null;
        if (this.match) {
            stepBaseLights(this.world, this.match, 0, {
                tileSize: this.tileSize,
                rules: this.rules,
                towns: this.towns
            });
        }
        this.pruneExtraLights();
        this.rebuildObservers();
        this.refreshLights();
        if (this.visibilityGrid) {
            syncNightVisibility(this.visibilityGrid, this.entities, this.lighting, {
                factions: this.factions,
                tileSize: this.tileSize,
                rules: this.rules,
                tileMap: this.tileMap
            });
        }
    }

    update(deltaTime = 0) {
        if (this.destroyed) return;
        if (this.match) {
            stepBaseLights(this.world, this.match, deltaTime, {
                tileSize: this.tileSize,
                rules: this.rules,
                towns: this.towns
            });
        }
        if (this.pruneExtraLights()) this.lastLightSig = null;
        this.refreshLights();
        if ((this.lighting?.clock?.sunlight ?? 1) < 0.5) {
            this.rebuildObservers();
        }
        if (this.visibilityGrid) {
            syncNightVisibility(this.visibilityGrid, this.entities, this.lighting, {
                factions: this.factions,
                tileSize: this.tileSize,
                rules: this.rules,
                tileMap: this.tileMap
            });
        }
    }

    shiftPosition(shift) {
        for (const town of this.towns) {
            if (town.tx !== undefined) town.tx += shift.dx;
            if (town.ty !== undefined) town.ty += shift.dy;
        }
        for (const light of this.extraLights) {
            if (light.tx !== undefined) light.tx += shift.dx;
            if (light.ty !== undefined) light.ty += shift.dy;
            if (light.x !== undefined) light.x += shift.x;
            if (light.y !== undefined) light.y += shift.y;
        }
        if (this.tileMap && this.visibilityGrid) {
            this.visibilityGrid.resize(this.tileMap.width, this.tileMap.height, shift.dx, shift.dy);
        }
        this.lightBytes = null;
        this.lightKindBytes = null;
        this.lastLightSig = null;
        this.refreshNow();
    }

    destroy() {
        if (this.world && this.world.dayNight === this) {
            delete this.world.dayNight;
            delete this.world.getTileLight;
            delete this.world.getSpeedMultiplier;
            delete this.world.getWorkSpeedMultiplier;
            delete this.world.canSeeEntity;
            delete this.world.canSeeTile;
            delete this.world.hasExploredTile;
        }
        this.observersByFaction.clear();
        this.extraLights = [];
        this.lightBytes = null;
        this.lightKindBytes = null;
        this.visibilityGrid = null;
        super.destroy();
    }
}
