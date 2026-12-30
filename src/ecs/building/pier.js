/**
 * Pier mooring berths, 3x fast ship loading, tanker-barge drop-off helpers,
 * engineer-capture ownership reset, and deck-unit loss on destruction (NV06).
 *
 * Pure deterministic ECS module: zero DOM, PIXI, Math.random, or wall-clock calls.
 */

import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { coveredIdOf } from "../../data/gameData.js";
import {
    BuildingComponent,
    Component,
    HealthComponent,
    MovementComponent,
    TransformComponent
} from "../Component.js";
import { System } from "../System.js";
import { halfSize, sideOf } from "../combat/targeting.js";
import { getPierExpansionSummary } from "./BuildingParts.js";

export const MAX_PIER_BERTHS = 2;
export const PIER_MOOR_RADIUS_TILES = 3.5;
export const PIER_BOARD_SPEED_MULTIPLIER = 3;
export const BEACH_BOARD_SECONDS = 1.5;
export const PIER_BOARD_SECONDS = BEACH_BOARD_SECONDS / PIER_BOARD_SPEED_MULTIPLIER;

function lookupDef(defs, id) {
    if (!defs || !id) return null;
    if (defs instanceof Map) return defs.get(id) || null;
    return defs[id] || null;
}

/**
 * True when `entity` is a completed, active pier building.
 * Piers never build or repair ships (`canBuildOrRepairShips` is always false).
 */
export function isPierBuilding(entity, buildingDefs = null) {
    if (!entity || !entity.active || entity.destroyed) return false;
    const b = entity.getComponent?.(BuildingComponent);
    if (!b || b.constructing) return false;
    if (b.isPier === true || b.buildingType === "pier") return true;
    const def = lookupDef(buildingDefs, b.buildingType);
    return Boolean(def && coveredIdOf(def, b.faction) === "pier");
}

/**
 * Piers never build or repair ships (only naval yards do).
 */
export function canBuildOrRepairShips(entity, buildingDefs = null) {
    if (isPierBuilding(entity, buildingDefs)) return false;
    const b = entity?.getComponent?.(BuildingComponent);
    return Boolean(b && !b.constructing && b.buildingType === "naval-yard");
}

/**
 * Plain JSON-serializable pier docking state (saved verbatim by SaveLoad.js).
 */
export class PierDockComponent extends Component {
    constructor({
        berths = [],
        queue = [],
        lastOwnerSide = null
    } = {}) {
        super();
        this.berths = Array.isArray(berths) ? berths.slice(0, MAX_PIER_BERTHS) : [];
        this.queue = Array.isArray(queue) ? [...queue] : [];
        this.lastOwnerSide = typeof lastOwnerSide === "string" ? lastOwnerSide : null;
    }

    toJSON() {
        return {
            berths: [...this.berths],
            queue: [...this.queue],
            lastOwnerSide: this.lastOwnerSide
        };
    }

    static fromJSON(data = {}) {
        return new PierDockComponent(data);
    }
}

/**
 * World-space mooring slots on either long side of a pier (plus attached `pier-berth` extensions).
 */
export function getPierBerthSpots(pierEntity, tileSize = DEFAULT_TILE_SIZE, world = null, buildingDefs = null) {
    const pos = pierEntity?.getComponent?.(TransformComponent);
    if (!pos) return [];
    const { halfW, halfH } = halfSize(pierEntity);
    const pad = tileSize * 0.6;
    const spots = halfW >= halfH
        ? [
            { x: pos.x, y: pos.y - halfH - pad, side: "north" },
            { x: pos.x, y: pos.y + halfH + pad, side: "south" }
        ]
        : [
            { x: pos.x - halfW - pad, y: pos.y, side: "west" },
            { x: pos.x + halfW + pad, y: pos.y, side: "east" }
        ];
    if (world) {
        const { berthEntities = [] } = getPierExpansionSummary(world, pierEntity, buildingDefs);
        for (const ext of berthEntities) {
            const ep = ext.getComponent?.(TransformComponent);
            if (!ep) continue;
            const eh = halfSize(ext);
            if (eh.halfW >= eh.halfH) {
                spots.push({ x: ep.x, y: ep.y - eh.halfH - pad, side: "north" });
                spots.push({ x: ep.x, y: ep.y + eh.halfH + pad, side: "south" });
            } else {
                spots.push({ x: ep.x - eh.halfW - pad, y: ep.y, side: "west" });
                spots.push({ x: ep.x + eh.halfW + pad, y: ep.y, side: "east" });
            }
        }
    }
    return spots;
}

function getOrCreateDock(pierEntity, world = null) {
    let dock = pierEntity.getComponent?.(PierDockComponent);
    if (!dock && typeof pierEntity.addComponent === "function") {
        dock = new PierDockComponent({ lastOwnerSide: sideOf(pierEntity) });
        pierEntity.addComponent(dock);
        world?.refreshEntity?.(pierEntity);
    }
    return dock;
}

/**
 * Pure deterministic ECS system tracking two-berth pier mooring, FIFO waiting
 * queues, 3x faster boarding duration, ownership reset on engineer capture,
 * and losing land units on deck when a pier is destroyed.
 */
export class PierSystem extends System {
    constructor(world, { buildingDefs = null, tileSize = DEFAULT_TILE_SIZE } = {}) {
        super(world);
        this.requiredComponents = [BuildingComponent, TransformComponent];
        // Run before UnitTransportSystem (3.55) and BuildingDamageSystem (3.7).
        this.priority = 3.5;
        this.buildingDefs = buildingDefs;
        this.tileSize = tileSize;
        if (world) {
            world.pierSystem = this;
        }
    }

    _syncDockOwnership(pierEntity, dock) {
        const currentSide = sideOf(pierEntity);
        if (dock.lastOwnerSide !== null && currentSide !== dock.lastOwnerSide) {
            dock.berths = [];
            dock.queue = [];
        }
        dock.lastOwnerSide = currentSide;
    }

    _maxBerthsOf(pierEntity) {
        return Math.max(MAX_PIER_BERTHS, getPierExpansionSummary(this.world, pierEntity, this.buildingDefs).maxBerths || MAX_PIER_BERTHS);
    }

    _pruneAndPromote(pierEntity, dock) {
        const pierSide = sideOf(pierEntity);
        const cap = this._maxBerthsOf(pierEntity);
        const keep = (id) => {
            const ship = this.world?.getEntityById?.(id);
            if (!ship || !ship.active || ship.destroyed) return false;
            const h = ship.getComponent?.(HealthComponent);
            if (h?.isDead) return false;
            return sideOf(ship) === pierSide;
        };
        dock.berths = dock.berths.filter(keep);
        dock.queue = dock.queue.filter((id) => !dock.berths.includes(id) && keep(id));
        while (dock.berths.length < cap && dock.queue.length > 0) {
            dock.berths.push(dock.queue.shift());
        }
    }

    update() {
        if (this.destroyed || !this.world) return;
        for (const entity of this.entities) {
            if (!isPierBuilding(entity, this.buildingDefs)) continue;
            const dock = getOrCreateDock(entity, this.world);
            if (!dock) continue;
            this._syncDockOwnership(entity, dock);
            this._pruneAndPromote(entity, dock);
        }
    }

    requestMoor(pierEntity, shipEntity) {
        if (!isPierBuilding(pierEntity, this.buildingDefs) || !shipEntity || !shipEntity.active || shipEntity.destroyed) {
            return { status: "rejected", berthIndex: -1 };
        }
        if (sideOf(pierEntity) !== sideOf(shipEntity)) {
            return { status: "rejected", berthIndex: -1 };
        }
        const dock = getOrCreateDock(pierEntity, this.world);
        this._syncDockOwnership(pierEntity, dock);
        this._pruneAndPromote(pierEntity, dock);

        const existingBerth = dock.berths.indexOf(shipEntity.id);
        if (existingBerth >= 0) {
            return { status: "moored", berthIndex: existingBerth };
        }
        const cap = this._maxBerthsOf(pierEntity);
        if (dock.berths.length < cap) {
            dock.queue = dock.queue.filter((id) => id !== shipEntity.id);
            dock.berths.push(shipEntity.id);
            return { status: "moored", berthIndex: dock.berths.length - 1 };
        }
        if (!dock.queue.includes(shipEntity.id)) {
            dock.queue.push(shipEntity.id);
        }
        return { status: "queued", berthIndex: -1 };
    }

    releaseMoor(pierEntity, shipEntity) {
        const dock = pierEntity?.getComponent?.(PierDockComponent);
        if (!dock || !shipEntity) return false;
        const wasBerth = dock.berths.includes(shipEntity.id);
        const wasQueue = dock.queue.includes(shipEntity.id);
        dock.berths = dock.berths.filter((id) => id !== shipEntity.id);
        dock.queue = dock.queue.filter((id) => id !== shipEntity.id);
        this._pruneAndPromote(pierEntity, dock);
        return wasBerth || wasQueue;
    }

    isShipMooredAtPier(world, shipEntity) {
        if (!world?.entities || !shipEntity || !shipEntity.active) return null;
        const shipSide = sideOf(shipEntity);
        for (const entity of world.entities) {
            if (!isPierBuilding(entity, this.buildingDefs)) continue;
            if (sideOf(entity) !== shipSide) continue;
            const dock = entity.getComponent?.(PierDockComponent);
            if (dock && dock.berths.includes(shipEntity.id)) return entity;
        }
        return null;
    }

    getBoardingSpeedMultiplier(world, transportEntity) {
        const pier = this.isShipMooredAtPier(world, transportEntity);
        if (!pier) return 1;
        const mult = getPierExpansionSummary(world, pier, this.buildingDefs).boardSpeedMultiplier || 1;
        return PIER_BOARD_SPEED_MULTIPLIER * mult;
    }

    boardDurationFor(world, transportEntity) {
        const mult = this.getBoardingSpeedMultiplier(world, transportEntity);
        return mult > 1 ? BEACH_BOARD_SECONDS / mult : BEACH_BOARD_SECONDS;
    }

    handlePierDestroyed(world, pierEntity) {
        if (!world || !pierEntity) return { lostUnitIds: [] };
        const dock = pierEntity.getComponent?.(PierDockComponent);
        if (dock) {
            dock.berths = [];
            dock.queue = [];
        }
        const pos = pierEntity.getComponent?.(TransformComponent);
        if (!pos) return { lostUnitIds: [] };
        const { halfW, halfH } = halfSize(pierEntity);
        const lostUnitIds = [];
        for (const ent of world.entities) {
            if (!ent || !ent.active || ent.destroyed || ent.id === pierEntity.id) continue;
            if (ent.hasComponent?.(BuildingComponent)) continue;
            const move = ent.getComponent?.(MovementComponent);
            if (!move || move.movementClass === "naval" || move.movementClass === "air") continue;
            const ep = ent.getComponent?.(TransformComponent);
            if (!ep) continue;
            if (Math.abs(ep.x - pos.x) <= halfW && Math.abs(ep.y - pos.y) <= halfH) {
                const h = ent.getComponent?.(HealthComponent);
                if (h && !h.isDead) {
                    h.takeDamage(h.maxHealth + 1, "high-explosive");
                }
                ent.active = false;
                lostUnitIds.push(ent.id);
            }
        }
        return { lostUnitIds };
    }

    destroy() {
        if (this.world?.pierSystem === this) {
            delete this.world.pierSystem;
        }
        super.destroy();
    }
}
