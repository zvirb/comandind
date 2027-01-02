/**
 * Pure, deterministic hit-testing and DS11 selection geometry helpers (U01).
 *
 * Zero DOM/PIXI dependencies and no `Math.random()` / `Date.now()` calls so
 * hit-test, box-select, own-faction filtering, and double-click-by-type rules
 * can be unit-tested cleanly in Node.
 */

import {
    BuildingComponent,
    HealthComponent,
    SelectableComponent,
    SpriteComponent,
    TransformComponent,
    UnitComponent
} from "./Component.js";
import { liftOf } from "./air/flightHeight.js";
import { AnimalComponent } from "./ResourceComponents.js";
import { RING_ALPHA, RING_HALO_ALPHA } from "../theme/art.js";
import { SIGNAL_COLORS, getStatusColors } from "../theme/colors.js";

export const DRAG_THRESHOLD_PX = 5;
export const DEFAULT_DOUBLE_CLICK_MS = 350;
export const DEFAULT_DOUBLE_CLICK_RADIUS_PX = 10;

const INFANTRY_TYPES = new Set(["rifle", "rocket", "engineer", "infantry"]);
const LIGHT_VEHICLE_TYPES = new Set(["scout", "apc", "aa", "light-tank", "light-vehicle"]);
const HEAVY_VEHICLE_TYPES = new Set([
    "heavy-tank", "builder", "mcv", "salvage-crawler", "mobile-mine",
    "mine-truck", "metal-truck", "oil-rig", "oil-tanker", "offshore-oil-rig", "tanker-barge", "walker"
]);
const AIR_TYPES = new Set(["air", "bomber", "heavy-bomber", "aircraft"]);

export function getEntityFaction(entity) {
    if (!entity) return null;
    const unit = entity.getComponent(UnitComponent);
    if (unit && (unit.playerId || unit.faction)) return unit.playerId || unit.faction;
    const building = entity.getComponent(BuildingComponent);
    if (building && (building.playerId || building.faction)) return building.playerId || building.faction;
    return null;
}

export function getEntityTypeKey(entity) {
    if (!entity) return null;
    const unit = entity.getComponent(UnitComponent);
    if (unit && unit.unitType) return unit.unitType;
    const building = entity.getComponent(BuildingComponent);
    if (building && building.buildingType) return building.buildingType;
    return null;
}

export function isBuildingEntity(entity) {
    return Boolean(entity && entity.getComponent(BuildingComponent));
}

export function isOwnSelectable(entity, playerFaction = null) {
    if (!entity || !entity.active || entity.destroyed) return false;
    const transform = entity.getComponent(TransformComponent);
    const selectable = entity.getComponent(SelectableComponent);
    if (!transform || !selectable || entity.hasComponent(AnimalComponent)) return false;

    const health = entity.getComponent(HealthComponent);
    if (health && (health.isDead || health.currentHealth <= 0)) return false;

    if (playerFaction) {
        const faction = getEntityFaction(entity);
        if (faction && faction !== playerFaction) return false;
    }
    return true;
}

const MAX_SICK_PART = 0.6; // like maxSicknessFraction of AB20
const SQUAD_PX = 120;

/** Thin and see-through: the ring marks the unit, the unit stays the thing you look at. */
const RING_LINE = Object.freeze({ strokeWidth: 1.25, alpha: RING_ALPHA, haloAlpha: RING_HALO_ALPHA });

/** Room between the picture and the lower edge of the bar over it, in px of the map. */
const BAR_GAP = 7;

/**
 * How far the bar of a long vehicle or ship comes down from the place in `getSelectionShapeSpec`, which clears one
 * that stands upright: it lies just above what is drawn (UI90). 0 for everything else.
 */
export function barDropOf(entity) {
    const selectable = entity?.getComponent(SelectableComponent);
    if (!(selectable?.length > 0) || entity.getComponent(BuildingComponent)) return 0;
    const sprite = entity.getComponent(SpriteComponent)?.sprite;
    const { trim, height } = sprite?.texture ?? {};
    const { rotation = 0, scaleY = 1 } = entity.getComponent(TransformComponent) ?? {};
    // The top of the picture as it is drawn now, or of a box of that length and width with that heading
    const top = trim && sprite.anchor
        ? (sprite.anchor.y * height - trim.y) * Math.abs(sprite.scale?.y ?? scaleY)
        : (Math.abs(Math.sin(rotation)) * selectable.length + Math.abs(Math.cos(rotation)) * selectable.width) / 2;
    const { height: barHeight, offsetY } = getSelectionShapeSpec(entity).hp;
    return Math.max(0, Math.round(-offsetY - barHeight - BAR_GAP - top));
}

/** How far up from an entity's place its bar and signs hang: its height in the air, less what the bar came down. */
export function barLiftOf(entity) {
    return liftOf(entity) - (entity.getComponent(SelectableComponent)?.barDrop ?? 0);
}

/**
 * DS11 selection ring/bracket and health bar geometry for an entity.
 * Uses approved theme colour tokens (`signal-select`, `status-hp-*`).
 */
export function getSelectionShapeSpec(entity) {
    const building = entity?.getComponent(BuildingComponent);
    if (building) {
        const width = building.footprintWidth || ((building.tileWidth || 2) * 48);
        const height = building.footprintHeight || ((building.tileHeight || 2) * 48);
        return {
            kind: "brackets",
            width,
            height,
            arm: 10,
            strokeWidth: 2,
            alpha: 0.85,
            haloAlpha: RING_HALO_ALPHA,
            dashed: false,
            color: SIGNAL_COLORS["signal-select"],
            hp: {
                width: Math.max(24, Math.round(width * 0.5)),
                height: 4,
                offsetY: -Math.round(height / 2) - 10
            }
        };
    }

    const { length = 0, width = 0 } = entity?.getComponent(SelectableComponent) || {};
    if (length > 0) {
        // Seen from above at an angle, like the art. The bar clears the vehicle when it stands upright
        return {
            kind: "ellipse",
            rx: Math.round(length / 2) + 6,
            ry: Math.round(width / 2) + 6,
            ...RING_LINE,
            dashed: false,
            color: SIGNAL_COLORS["signal-select"],
            hp: { width: Math.min(56, Math.round(length * 0.5)), height: 3, offsetY: -Math.round(length / 2) - 12 }
        };
    }

    const unit = entity?.getComponent(UnitComponent);
    const typeKey = getEntityTypeKey(entity) || "";
    if (unit?.unitClass === "infantry" || INFANTRY_TYPES.has(typeKey)) {
        return {
            kind: "ellipse",
            rx: 12,
            ry: 7,
            ...RING_LINE,
            dashed: false,
            color: SIGNAL_COLORS["signal-select"],
            hp: { width: 14, height: 2, offsetY: -26 }
        };
    }
    if (unit?.unitClass === "air" || AIR_TYPES.has(typeKey)) {
        const isBomber = typeKey === "bomber" || typeKey === "heavy-bomber";
        return {
            kind: "ellipse",
            rx: isBomber ? 34 : 24,
            ry: isBomber ? 21 : 15,
            ...RING_LINE,
            dashed: true,
            color: SIGNAL_COLORS["signal-select"],
            hp: { width: isBomber ? 36 : 26, height: 3, offsetY: -34 }
        };
    }
    if (unit?.isHeavy || HEAVY_VEHICLE_TYPES.has(typeKey)) {
        return {
            kind: "ellipse",
            rx: 44,
            ry: 27,
            ...RING_LINE,
            dashed: false,
            color: SIGNAL_COLORS["signal-select"],
            hp: { width: 36, height: 3, offsetY: -44 }
        };
    }
    if (LIGHT_VEHICLE_TYPES.has(typeKey)) {
        return {
            kind: "ellipse",
            rx: 27,
            ry: 17,
            ...RING_LINE,
            dashed: false,
            color: SIGNAL_COLORS["signal-select"],
            hp: { width: 22, height: 3, offsetY: -28 }
        };
    }
    // Medium vehicle default
    return {
        kind: "ellipse",
        rx: 34,
        ry: 21,
        ...RING_LINE,
        dashed: false,
        color: SIGNAL_COLORS["signal-select"],
        hp: { width: 28, height: 3, offsetY: -34 }
    };
}

/** DS11 health bar colour token for a health fraction in [0, 1]. */
export function getHealthBarColor(healthPercent) {
    const status = getStatusColors();
    if (healthPercent > 0.6) return status["status-hp-high"];
    if (healthPercent > 0.25) return status["status-hp-mid"];
    return status["status-hp-low"];
}

/** Whether a health bar should be visible under the accessibility mode (UI29 / DS22). */
export function shouldShowHealthBar(mode, { selected = false, hovered = false, pct = 1 } = {}) {
    const damaged = pct < 1 - 1e-4;
    if (mode === "always") return true;
    if (mode === "damaged") return damaged;
    return Boolean(selected || hovered || damaged);
}

/** How sick a soldier is from crystals: 0 well, 1 as sick as it gets (AB20). */
export function sicknessOf(health) {
    const sick = Number(health?.crystalSickHp) || 0;
    if (sick <= 0 || health.isDead) return 0;
    return Math.min(1, sick / Math.max(1, health.maxHealth * MAX_SICK_PART));
}

/** One of every squad, the sickest: `sick` holds `{ transform, part }`, a squad stands within SQUAD_PX of it. */
export function sickestOfEachSquad(sick) {
    const signs = [];
    for (const soldier of [...sick].sort((a, b) => b.part - a.part || a.entity.id - b.entity.id)) {
        const { x, y } = soldier.transform;
        if (signs.every(({ transform }) => Math.hypot(transform.x - x, transform.y - y) > SQUAD_PX)) signs.push(soldier);
    }
    return signs;
}

/** Return true iff world point `(x, y)` hits `entity`. */
export function entityContainsPoint(entity, x, y) {
    const transform = entity?.getComponent(TransformComponent);
    const selectable = entity?.getComponent(SelectableComponent);
    if (!transform || !selectable) return false;

    const building = entity.getComponent(BuildingComponent);
    if (building) {
        const w = building.footprintWidth || ((building.tileWidth || 2) * 48);
        const h = building.footprintHeight || ((building.tileHeight || 2) * 48);
        return (
            x >= transform.x - w / 2 &&
            x <= transform.x + w / 2 &&
            y >= transform.y - h / 2 &&
            y <= transform.y + h / 2
        );
    }

    const dx = x - transform.x;
    const dy = y - (transform.y - liftOf(entity)); // an aircraft is clicked where it is seen
    if (selectable.length > 0) {
        // The vehicle as it stands, turned with its heading
        const cos = Math.cos(transform.rotation);
        const sin = Math.sin(transform.rotation);
        return Math.abs(dx * cos + dy * sin) <= selectable.length / 2
            && Math.abs(dy * cos - dx * sin) <= selectable.width / 2;
    }
    const radius = selectable.selectableRadius ?? 20;
    return (dx * dx + dy * dy) <= (radius * radius);
}

function entityEdgeDistance(entity, x, y) {
    const transform = entity.getComponent(TransformComponent);
    const building = entity.getComponent(BuildingComponent);
    if (building) {
        const halfW = (building.footprintWidth || ((building.tileWidth || 2) * 48)) / 2;
        const halfH = (building.footprintHeight || ((building.tileHeight || 2) * 48)) / 2;
        const cx = Math.max(transform.x - halfW, Math.min(x, transform.x + halfW));
        const cy = Math.max(transform.y - halfH, Math.min(y, transform.y + halfH));
        return Math.hypot(x - cx, y - cy);
    }
    const selectable = entity.getComponent(SelectableComponent);
    const dx = x - transform.x;
    const dy = y - (transform.y - liftOf(entity));
    if (selectable?.length > 0) {
        const cos = Math.cos(transform.rotation);
        const sin = Math.sin(transform.rotation);
        const lx = Math.abs(dx * cos + dy * sin) - selectable.length / 2;
        const ly = Math.abs(dy * cos - dx * sin) - selectable.width / 2;
        return Math.hypot(Math.max(0, lx), Math.max(0, ly));
    }
    const radius = selectable?.selectableRadius ?? 20;
    return Math.max(0, Math.hypot(dx, dy) - radius);
}

/**
 * Hit-test world point `(x, y)` against `entities`.
 * Orders matches by `selectable.selectionPriority` descending, then closest
 * center distance, then entity ID ascending for strict determinism.
 * With `nearestWins: true` and `minWorldRadius > 0` (touch Play / UI16),
 * matches within `minWorldRadius` of any visible entity and picks the nearest.
 */
export function hitTestPoint(entities, x, y, { playerFaction = null, requireOwn = false, accept = () => true, minWorldRadius = 0, nearestWins = false } = {}) {
    let best = null;
    let bestPriority = -Infinity;
    let bestDistSq = Infinity;
    const useRadius = Number.isFinite(minWorldRadius) && minWorldRadius > 0;

    for (const entity of entities) {
        if (requireOwn) {
            if (!isOwnSelectable(entity, playerFaction)) continue;
        } else {
            if (!entity || !entity.active || entity.destroyed) continue;
            const health = entity.getComponent(HealthComponent);
            if (health && (health.isDead || health.currentHealth <= 0)) continue;
        }

        const direct = entityContainsPoint(entity, x, y);
        if (!direct && (!useRadius || entityEdgeDistance(entity, x, y) > minWorldRadius)) continue;
        if (!accept(entity)) continue;

        const transform = entity.getComponent(TransformComponent);
        const selectable = entity.getComponent(SelectableComponent);
        const priority = selectable.selectionPriority ?? 0;
        const dx = transform.x - x;
        const dy = transform.y - liftOf(entity) - y;
        const distSq = dx * dx + dy * dy;

        const wins = nearestWins
            ? (distSq < bestDistSq || (distSq === bestDistSq && (priority > bestPriority || (priority === bestPriority && (!best || entity.id < best.id)))))
            : (priority > bestPriority || (priority === bestPriority && (distSq < bestDistSq || (distSq === bestDistSq && (!best || entity.id < best.id)))));
        if (wins) {
            best = entity;
            bestPriority = priority;
            bestDistSq = distSq;
        }
    }

    return best;
}

/** Normalize screen-space drag coordinates and detect click vs box drag. */
export function computeDragBox(start = { x: 0, y: 0 }, end = { x: 0, y: 0 }, thresholdPx = DRAG_THRESHOLD_PX) {
    const minX = Math.min(start.x, end.x);
    const maxX = Math.max(start.x, end.x);
    const minY = Math.min(start.y, end.y);
    const maxY = Math.max(start.y, end.y);
    const width = maxX - minX;
    const height = maxY - minY;
    return {
        minX,
        minY,
        maxX,
        maxY,
        width,
        height,
        isDrag: width > thresholdPx || height > thresholdPx
    };
}

/**
 * Select entities inside a world-space rectangle.
 * Defaults to own entities only and prefers units over buildings when any
 * matching unit falls inside the box (standard RTS box-select feel).
 */
export function hitTestBox(entities, minX, minY, maxX, maxY, {
    playerFaction = null,
    ownOnly = true,
    preferUnitsOverBuildings = true
} = {}) {
    const loX = Math.min(minX, maxX);
    const hiX = Math.max(minX, maxX);
    const loY = Math.min(minY, maxY);
    const hiY = Math.max(minY, maxY);

    const units = [];
    const buildings = [];

    for (const entity of entities) {
        if (ownOnly) {
            if (!isOwnSelectable(entity, playerFaction)) continue;
        } else {
            if (!entity || !entity.active || entity.destroyed) continue;
            const health = entity.getComponent(HealthComponent);
            if (health && (health.isDead || health.currentHealth <= 0)) continue;
        }

        const transform = entity.getComponent(TransformComponent);
        const selectable = entity.getComponent(SelectableComponent);
        if (!transform || !selectable) continue;

        const seenY = transform.y - liftOf(entity);
        if (transform.x >= loX && transform.x <= hiX && seenY >= loY && seenY <= hiY) {
            if (isBuildingEntity(entity)) buildings.push(entity);
            else units.push(entity);
        }
    }

    if (preferUnitsOverBuildings && units.length > 0) {
        return units.sort((a, b) => a.id - b.id);
    }
    return [...units, ...buildings].sort((a, b) => a.id - b.id);
}

/**
 * Double-click same-type selection: returns all active own entities sharing
 * `getEntityTypeKey(referenceEntity)` inside `viewportBounds` (or everywhere
 * when `viewportBounds` is omitted/null).
 */
export function selectSameTypeInViewport(entities, referenceEntity, viewportBounds = null, {
    playerFaction = null
} = {}) {
    const targetType = getEntityTypeKey(referenceEntity);
    if (!targetType || !isOwnSelectable(referenceEntity, playerFaction)) return [];

    const effectiveFaction = playerFaction || getEntityFaction(referenceEntity);
    const matches = [];

    for (const entity of entities) {
        if (!isOwnSelectable(entity, effectiveFaction)) continue;
        if (getEntityTypeKey(entity) !== targetType) continue;

        if (viewportBounds) {
            const transform = entity.getComponent(TransformComponent);
            if (
                transform.x < viewportBounds.x ||
                transform.x > viewportBounds.x + viewportBounds.width ||
                transform.y < viewportBounds.y ||
                transform.y > viewportBounds.y + viewportBounds.height
            ) {
                continue;
            }
        }
        matches.push(entity);
    }

    return matches.sort((a, b) => a.id - b.id);
}
