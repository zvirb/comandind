/**
 * Pure deterministic magnetic compass/instrument anomaly helpers for bolide
 * impact craters (M17; Storyboard I panels 1.1, 4.1, 5.2).
 *
 * Unhardened radar/minimap unit blips and guided/ballistic shots inside a
 * crater floor anomaly suffer bounded deterministic jitter/scatter, while
 * optical rangefinders (GEC), direct line-of-sight, and instant weapons remain
 * unaffected. No DOM, PIXI, wall-clock timers, or Math.random.
 */

import { BuildingComponent, CombatComponent, TransformComponent, UnitComponent } from "../ecs/Component.js";
import { DEFAULT_TILE_SIZE } from "./TileMap.js";

export const DEFAULT_BOLIDE_ANOMALY_RULES = Object.freeze({
    radiusTiles: 5,
    rimRangeBonusTiles: 1,
    radarJitterTiles: 2.5,
    ballisticScatterTiles: 1.2,
    homingScatterTiles: 1.6,
    opticalImmuneFactions: Object.freeze(["factionC"]),
    opticalImmuneUnits: Object.freeze(["rangefinder-car", "precision-tank", "oscillating-light-tank"]),
    opticalImmuneBuildings: Object.freeze(["rangefinder-balloon"])
});

function hash32(a, b = 0, c = 0, d = 0) {
    let h = 0x811c9dc5;
    for (const v of [a, b, c, d]) {
        const n = Math.trunc(Number(v) || 0) | 0;
        h ^= n;
        h = Math.imul(h, 0x01000193) >>> 0;
    }
    h ^= h >>> 16;
    h = Math.imul(h, 0x7feb352d) >>> 0;
    h ^= h >>> 15;
    h = Math.imul(h, 0x846ca68b) >>> 0;
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
}

function hashString(str) {
    let h = 2166136261;
    const s = String(str || "");
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
    }
    return h | 0;
}

/** Merge optional `rules.json` bolideAnomaly settings with defaults. */
export function normalizeAnomalyRules(rules = null) {
    if (!rules || typeof rules !== "object") return DEFAULT_BOLIDE_ANOMALY_RULES;
    return {
        radiusTiles: Number.isFinite(rules.radiusTiles) && rules.radiusTiles > 0
            ? rules.radiusTiles
            : DEFAULT_BOLIDE_ANOMALY_RULES.radiusTiles,
        rimRangeBonusTiles: Number.isFinite(rules.rimRangeBonusTiles) && rules.rimRangeBonusTiles >= 0
            ? rules.rimRangeBonusTiles
            : DEFAULT_BOLIDE_ANOMALY_RULES.rimRangeBonusTiles,
        radarJitterTiles: Number.isFinite(rules.radarJitterTiles) && rules.radarJitterTiles >= 0
            ? rules.radarJitterTiles
            : DEFAULT_BOLIDE_ANOMALY_RULES.radarJitterTiles,
        ballisticScatterTiles: Number.isFinite(rules.ballisticScatterTiles) && rules.ballisticScatterTiles >= 0
            ? rules.ballisticScatterTiles
            : DEFAULT_BOLIDE_ANOMALY_RULES.ballisticScatterTiles,
        homingScatterTiles: Number.isFinite(rules.homingScatterTiles) && rules.homingScatterTiles >= 0
            ? rules.homingScatterTiles
            : DEFAULT_BOLIDE_ANOMALY_RULES.homingScatterTiles,
        opticalImmuneFactions: Array.isArray(rules.opticalImmuneFactions)
            ? rules.opticalImmuneFactions
            : DEFAULT_BOLIDE_ANOMALY_RULES.opticalImmuneFactions,
        opticalImmuneUnits: Array.isArray(rules.opticalImmuneUnits)
            ? rules.opticalImmuneUnits
            : DEFAULT_BOLIDE_ANOMALY_RULES.opticalImmuneUnits,
        opticalImmuneBuildings: Array.isArray(rules.opticalImmuneBuildings)
            ? rules.opticalImmuneBuildings
            : DEFAULT_BOLIDE_ANOMALY_RULES.opticalImmuneBuildings
    };
}

/** Query whether tile `(tx, ty)` lies within any bolide crater magnetic anomaly zone. */
export function getMagneticAnomalyAtTile(tx, ty, craters = [], rules = null) {
    if (!Array.isArray(craters) || craters.length === 0) return null;
    const cfg = normalizeAnomalyRules(rules);
    let strongest = null;
    for (let i = 0; i < craters.length; i++) {
        const crater = craters[i];
        if (!crater) continue;
        const radiusTiles = Number.isFinite(crater.anomalyRadiusTiles) && crater.anomalyRadiusTiles > 0
            ? crater.anomalyRadiusTiles
            : cfg.radiusTiles;
        const dist = Math.hypot(tx - crater.centerX, ty - crater.centerY);
        if (dist > radiusTiles) continue;
        const strength = Math.max(0.25, 1 - dist / radiusTiles);
        if (!strongest || strength > strongest.strength) {
            strongest = { crater, craterIndex: i, distanceTiles: dist, radiusTiles, strength };
        }
    }
    return strongest;
}

/** Query whether world pixel `(wx, wy)` lies inside any bolide crater magnetic anomaly zone. */
export function getMagneticAnomalyAt(wx, wy, craters = [], { tileSize = DEFAULT_TILE_SIZE, rules = null } = {}) {
    if (!Array.isArray(craters) || craters.length === 0 || !tileSize) return null;
    const tx = wx / tileSize - 0.5;
    const ty = wy / tileSize - 0.5;
    return getMagneticAnomalyAtTile(tx, ty, craters, rules);
}

/** Deterministic compass deflection angle inside a crater floor anomaly (radians). */
export function getCompassDeflectionAt(wx, wy, craters = [], { tileSize = DEFAULT_TILE_SIZE, tick = 0, rules = null } = {}) {
    const anomaly = getMagneticAnomalyAt(wx, wy, craters, { tileSize, rules });
    if (!anomaly) {
        return { active: false, angleRad: 0, strength: 0, crater: null };
    }
    const seed = hashString(anomaly.crater.id);
    const spin = hash32(seed, Math.floor(tick / 4), Math.round(wx), Math.round(wy));
    const angleRad = spin * Math.PI * 2;
    return { active: true, angleRad, strength: anomaly.strength, crater: anomaly.crater };
}

/**
 * Whether a faction or entity has optical rangefinder immunity to magnetic
 * compass/radar/guidance anomalies (GEC, rangefinder units/buildings).
 */
export function hasOpticalImmunity(entityOrFaction, rules = null) {
    if (!entityOrFaction) return false;
    const cfg = normalizeAnomalyRules(rules);
    if (typeof entityOrFaction === "string") {
        return cfg.opticalImmuneFactions.includes(entityOrFaction);
    }
    if (entityOrFaction.opticalRangefinder === true) return true;

    const unit = typeof entityOrFaction.getComponent === "function"
        ? entityOrFaction.getComponent(UnitComponent)
        : null;
    const building = typeof entityOrFaction.getComponent === "function"
        ? entityOrFaction.getComponent(BuildingComponent)
        : null;
    const combat = typeof entityOrFaction.getComponent === "function"
        ? entityOrFaction.getComponent(CombatComponent)
        : null;

    if (unit?.opticalRangefinder === true || building?.opticalRangefinder === true || combat?.weapon?.opticalRangefinder === true) {
        return true;
    }
    const faction = unit?.faction ?? building?.faction ?? entityOrFaction.faction ?? null;
    if (faction && cfg.opticalImmuneFactions.includes(faction)) {
        return true;
    }
    const unitType = unit?.unitType ?? entityOrFaction.unitType ?? null;
    if (unitType && cfg.opticalImmuneUnits.includes(unitType)) {
        return true;
    }
    const buildingType = building?.buildingType ?? entityOrFaction.buildingType ?? null;
    if (buildingType && cfg.opticalImmuneBuildings.includes(buildingType)) {
        return true;
    }
    return false;
}

/**
 * Deterministically jitter an unhardened unit's radar/minimap blip when inside
 * a bolide crater magnetic anomaly without direct line-of-sight or optical immunity.
 */
export function scrambleRadarBlip({
    entity,
    x,
    y,
    viewerFaction = null,
    craters = [],
    tileSize = DEFAULT_TILE_SIZE,
    tick = 0,
    directLineOfSight = false,
    viewerOpticalImmune = false,
    rules = null,
    mapWidth = 0,
    mapHeight = 0
} = {}) {
    const isUnit = Boolean(
        entity && (
            (typeof entity.hasComponent === "function" && entity.hasComponent(UnitComponent)) ||
            entity.isUnit === true
        )
    );
    if (!isUnit || !Array.isArray(craters) || craters.length === 0) {
        return { x, y, scrambled: false, dx: 0, dy: 0, anomaly: null };
    }
    const cfg = normalizeAnomalyRules(rules);
    if (
        directLineOfSight ||
        viewerOpticalImmune ||
        hasOpticalImmunity(viewerFaction, cfg) ||
        hasOpticalImmunity(entity, cfg)
    ) {
        return { x, y, scrambled: false, dx: 0, dy: 0, anomaly: null };
    }

    const anomaly = getMagneticAnomalyAt(x, y, craters, { tileSize, rules: cfg });
    if (!anomaly || cfg.radarJitterTiles <= 0) {
        return { x, y, scrambled: false, dx: 0, dy: 0, anomaly: null };
    }

    const entityId = entity?.id ?? 0;
    const craterHash = hashString(anomaly.crater.id);
    const step = Math.floor((Number(tick) || 0) / 8);
    const angle = hash32(entityId, craterHash, step, 1) * Math.PI * 2;
    const mag = (0.35 + 0.65 * hash32(entityId, craterHash, step, 2)) * cfg.radarJitterTiles * tileSize * anomaly.strength;
    let nx = x + Math.cos(angle) * mag;
    let ny = y + Math.sin(angle) * mag;
    if (mapWidth > 0 && mapHeight > 0) {
        nx = Math.max(0, Math.min(mapWidth * tileSize, nx));
        ny = Math.max(0, Math.min(mapHeight * tileSize, ny));
    }
    return { x: nx, y: ny, scrambled: true, dx: nx - x, dy: ny - y, anomaly };
}

/**
 * Compute deterministic ballistic/homing guidance scatter when firing from or
 * into a bolide crater anomaly. Instant weapons, direct line-of-sight, and
 * optical rangefinders (GEC) incur zero scatter.
 */
export function computeGuidanceScatter({
    attacker = null,
    targetX = 0,
    targetY = 0,
    weapon = null,
    projectileType = "instant",
    craters = [],
    tileSize = DEFAULT_TILE_SIZE,
    shotSeq = 0,
    directLineOfSight = false,
    spotterOpticalImmune = false,
    rules = null
} = {}) {
    if (!Array.isArray(craters) || craters.length === 0) {
        return { dx: 0, dy: 0, scattered: false, strength: 0 };
    }
    if (projectileType === "instant" || directLineOfSight === true) {
        return { dx: 0, dy: 0, scattered: false, strength: 0 };
    }
    const cfg = normalizeAnomalyRules(rules);
    if (spotterOpticalImmune || hasOpticalImmunity(attacker, cfg) || weapon?.opticalRangefinder === true) {
        return { dx: 0, dy: 0, scattered: false, strength: 0 };
    }

    const attackerAt = typeof attacker?.getComponent === "function"
        ? attacker.getComponent(TransformComponent)
        : null;
    const aAnom = attackerAt
        ? getMagneticAnomalyAt(attackerAt.x, attackerAt.y, craters, { tileSize, rules: cfg })
        : null;
    const tAnom = getMagneticAnomalyAt(targetX, targetY, craters, { tileSize, rules: cfg });
    const strength = Math.max(aAnom?.strength ?? 0, tAnom?.strength ?? 0);
    if (strength <= 0) {
        return { dx: 0, dy: 0, scattered: false, strength: 0 };
    }

    const maxScatterTiles = projectileType === "homing"
        ? cfg.homingScatterTiles
        : cfg.ballisticScatterTiles;
    if (maxScatterTiles <= 0) {
        return { dx: 0, dy: 0, scattered: false, strength: 0 };
    }

    const attackerId = attacker?.id ?? 0;
    const rx = Math.round(targetX);
    const ry = Math.round(targetY);
    const angle = hash32(attackerId, shotSeq, rx, ry) * Math.PI * 2;
    const mag = (0.4 + 0.6 * hash32(attackerId, shotSeq + 7919, ry, rx)) * maxScatterTiles * tileSize * strength;
    return {
        dx: Math.cos(angle) * mag,
        dy: Math.sin(angle) * mag,
        scattered: true,
        strength
    };
}
