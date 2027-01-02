/**
 * Unstable chemical compound volatility for high-energy Geneva (GEC) munitions
 * and vehicles (docs/gameplay/units-1950.md).
 *
 * Three deterministic behaviours (never Math.random()):
 *  1. Rare breech / over-pressure misfire on firing (Tier 3–4 unstable weapons).
 *  2. Critical-damage cook-off roll when surviving at or below `cookOffThreshold`.
 *  3. Volatile chemical blast on destruction damaging both friend and foe.
 *
 * Plain JSON fields on VolatileComponent so SaveLoad.js preserves state verbatim.
 */

import { createSeededRng, deriveSeed } from "../../core/seededRandom.js";
import { BuildingComponent, Component, HealthComponent, TransformComponent } from "../Component.js";
import { TargetGrid } from "./TargetGrid.js";
import { distanceToEdge } from "./targeting.js";
import { splashShare } from "./splash.js";
import { applyExplosionGroundMark, applyFireGroundMark } from "../../map/shelledAndBurntGround.js";

const DEFAULT_TILE_SIZE = 48;
const MISFIRE_RADIUS_TILES = 1.2;

export class VolatileComponent extends Component {
    /**
     * @param {object} [spec] - `volatility` block from units.json
     */
    constructor({
        deathDamage = 35,
        deathRadius = 1.8,
        cookOffThreshold = 0.35,
        cookOffChance = 0,
        misfireChance = 0,
        misfireDamage = 0
    } = {}) {
        super();
        this.deathDamage = deathDamage;
        this.deathRadius = deathRadius;
        this.cookOffThreshold = cookOffThreshold;
        this.cookOffChance = cookOffChance;
        this.misfireChance = misfireChance;
        this.misfireDamage = misfireDamage;
        this.shotsFired = 0;
        this.hitsTaken = 0;
        this.detonated = false;
    }
}

function deterministicRoll(world, entity, salt) {
    const base = world?.seed ?? 1;
    const tick = world?.tick ?? 0;
    const id = entity?.id ?? 0;
    const mixed = ((id * 1315423911) ^ (tick * 2654435761) ^ (salt * 2246822519)) >>> 0;
    return createSeededRng(deriveSeed(base, mixed)).next();
}

function applyChemicalArea(world, centerX, centerY, radiusTiles, baseDamage, tileSize, excludeId = null) {
    const radiusPx = radiusTiles * tileSize;
    if (world?.tileMap?.ground) {
        applyExplosionGroundMark(world.tileMap, centerX, centerY, {
            damage: baseDamage,
            radiusTiles,
            tileSize,
            world
        });
        applyFireGroundMark(world.tileMap, centerX, centerY, {
            radiusTiles: radiusTiles * 0.9,
            intensity: 95,
            tileSize,
            world
        });
    }
    const grid = new TargetGrid(world.entities);
    const affected = [];
    const chainQueue = [];

    for (const { entity, x, y, halfW, halfH } of grid.within(centerX, centerY, radiusPx)) {
        if (!entity.active || entity.id === excludeId) continue;
        const health = entity.getComponent(HealthComponent);
        if (!health || health.isDead) continue;
        const distance = distanceToEdge(centerX, centerY, { x, y, halfW, halfH });
        const share = splashShare({ radius: radiusPx, edgeDamage: 0.25 }, distance);
        const dmg = share > 0 ? Math.max(1, Math.round(baseDamage * share)) : 0;
        if (dmg <= 0) continue;
        const applied = health.takeDamage(dmg, "high-explosive") ?? 0;
        world?.emotionSystem?.recordDamage({
            target: entity,
            damage: applied,
            maxHealth: health.maxHealth,
            killed: health.isDead
        });
        // BuildingDamageSystem blows up a building in its turn, and leaves the rubble
        if (health.isDead && !entity.hasComponent(BuildingComponent)) {
            entity.active = false;
            const otherVol = entity.getComponent(VolatileComponent);
            if (otherVol && !otherVol.detonated) chainQueue.push(entity);
        }
        affected.push({ target: entity, damage: applied, killed: health.isDead });
    }
    return { affected, chainQueue };
}

function drainVolatileQueue(world, queue, tileSize) {
    const allHits = [];
    while (queue.length > 0) {
        const current = queue.shift();
        const cv = current.getComponent(VolatileComponent);
        const ct = current.getComponent(TransformComponent);
        if (!cv || !ct) continue;
        const { affected, chainQueue } = applyChemicalArea(
            world, ct.x, ct.y, cv.deathRadius, cv.deathDamage, tileSize, current.id
        );
        allHits.push(...affected);
        for (const chained of chainQueue) {
            const nextVol = chained.getComponent(VolatileComponent);
            if (nextVol && !nextVol.detonated) {
                nextVol.detonated = true;
                queue.push(chained);
            }
        }
    }
    return allHits;
}

/**
 * Trigger an entity's destruction chemical blast (with bounded chain-reaction
 * handling so mutual detonations terminate safely without stack overflow).
 */
export function detonateVolatile(world, entity, tileSize = DEFAULT_TILE_SIZE) {
    const vol = entity?.getComponent(VolatileComponent);
    if (!vol || vol.detonated) return [];
    const tr = entity.getComponent(TransformComponent);
    if (!tr) return [];

    vol.detonated = true;
    return drainVolatileQueue(world, [entity], tileSize);
}

/**
 * Check whether a damaged volatile entity suffers a catastrophic cook-off
 * while surviving below its critical HP threshold.
 *
 * @returns {boolean} true if a cook-off killed and detonated the entity
 */
export function checkVolatileCookOff(world, entity, tileSize = DEFAULT_TILE_SIZE) {
    const vol = entity?.getComponent(VolatileComponent);
    const health = entity?.getComponent(HealthComponent);
    if (!vol || !health || health.isDead || vol.detonated || vol.cookOffChance <= 0) return false;
    if (health.currentHealth / health.maxHealth > vol.cookOffThreshold) return false;

    vol.hitsTaken += 1;
    const roll = deterministicRoll(world, entity, 17 + vol.hitsTaken);
    if (roll >= vol.cookOffChance) return false;

    const applied = health.takeDamage(health.currentHealth, "high-explosive") ?? 0;
    world?.emotionSystem?.recordDamage({
        target: entity,
        damage: applied,
        maxHealth: health.maxHealth,
        killed: health.isDead
    });
    if (entity.hasComponent(BuildingComponent)) return true; // as above
    entity.active = false;
    detonateVolatile(world, entity, tileSize);
    return true;
}

/**
 * Check whether a firing volatile weapon suffers a rare breech/over-pressure
 * misfire, scorching itself and anything immediately beside it.
 *
 * @returns {boolean} true if a misfire occurred
 */
export function checkVolatileMisfire(world, entity, tileSize = DEFAULT_TILE_SIZE) {
    const vol = entity?.getComponent(VolatileComponent);
    const health = entity?.getComponent(HealthComponent);
    const tr = entity?.getComponent(TransformComponent);
    if (!vol || !health || !tr || health.isDead || vol.misfireChance <= 0 || vol.misfireDamage <= 0) return false;

    vol.shotsFired += 1;
    const roll = deterministicRoll(world, entity, 991 + vol.shotsFired);
    if (roll >= vol.misfireChance) return false;

    const applied = health.takeDamage(vol.misfireDamage, "high-explosive") ?? 0;
    world?.emotionSystem?.recordDamage({
        target: entity,
        damage: applied,
        maxHealth: health.maxHealth,
        killed: health.isDead
    });
    const { chainQueue } = applyChemicalArea(
        world, tr.x, tr.y, MISFIRE_RADIUS_TILES, Math.round(vol.misfireDamage * 0.75), tileSize, entity.id
    );
    const pending = [];
    if (health.isDead) {
        entity.active = false;
        if (!vol.detonated) {
            vol.detonated = true;
            pending.push(entity);
        }
    }
    for (const chained of chainQueue) {
        const nextVol = chained.getComponent(VolatileComponent);
        if (nextVol && !nextVol.detonated) {
            nextVol.detonated = true;
            pending.push(chained);
        }
    }
    if (pending.length > 0) drainVolatileQueue(world, pending, tileSize);
    return true;
}
