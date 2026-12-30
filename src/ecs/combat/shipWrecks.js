/**
 * Sinking ships, permanent shallow/middle-depth wrecks, cover, and sea debris (NV13, Q13).
 *
 * Rules (docs/gameplay/sinking-ships.md & docs/gameplay/ships-and-docks.md):
 * - Destroyed ships sink over 5 to 30 seconds by size, choosing a fitting style
 *   (over the bow, over the stern, rolling over, breaking in two, or burning first)
 *   deterministically from the hit kind and match PRNG.
 * - In deep water (all hull tiles DEEP), the ship is gone (only oil, driftwood & crates).
 * - In shallow water (SHALLOW), the wreck settles on the bottom at the ship's exact
 *   heading and blocks ALL ships over its real oriented hull footprint (`blockLevel = 1`).
 *   Soldiers can take cover on what stands out of the water (`providesCover = true`),
 *   and it has no owner (`owner = null`).
 * - In middle depth (MIDDLE), the wreck blocks only capital ships (cruisers and
 *   aircraft carriers, `blockLevel = 2`); smaller ships pass over it.
 * - Wrecks stay permanently until cleared (`clearShipWreck`, used by NV15 salvage ships).
 * - Every sinking leaves oil slick, driftwood, and 1-3 pickup crates (steel or food)
 *   that any side's unit or ship can collect.
 *
 * Pure deterministic module: zero DOM, PIXI, Math.random, or wall-clock timers.
 */

import { createSeededRng } from "../../core/seededRandom.js";
import { addFactionResource } from "../../game/matchState.js";
import { DEFAULT_TILE_SIZE, TERRAIN, waterDepthAt, WATER_DEPTH } from "../../map/TileMap.js";
import {
    Component,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { System } from "../System.js";
import { sideOf } from "./targeting.js";

export const SINK_STYLES = Object.freeze([
    "sink-bow",
    "sink-stern",
    "sink-roll",
    "sink-break",
    "sink-burn"
]);

export const WRECK_STATES = Object.freeze([
    "wreck-upright",
    "wreck-side",
    "wreck-halves",
    "wreck-mid",
    "wreck-rusty"
]);

/** Sinking duration in seconds by ship role (5 to 30 s per NV13). */
export const SINK_DURATION_BY_ROLE = Object.freeze({
    gunboat: 5,
    "landing-craft": 8,
    "salvage-barge": 10,
    "salvage-tug": 10,
    "salvage-pontoon": 10,
    frigate: 12,
    "container-ship": 20,
    cruiser: 24,
    "aircraft-carrier": 30
});

/** Real hull dimensions (length x width in tiles) matching docs/gameplay/ships-and-docks.md. */
export const SHIP_HULL_DIMENSIONS = Object.freeze({
    gunboat: Object.freeze({ length: 3, width: 1 }),
    "landing-craft": Object.freeze({ length: 5, width: 3 }),
    "salvage-barge": Object.freeze({ length: 4, width: 2 }),
    "salvage-tug": Object.freeze({ length: 4, width: 2 }),
    "salvage-pontoon": Object.freeze({ length: 4, width: 2 }),
    frigate: Object.freeze({ length: 5, width: 2 }),
    "container-ship": Object.freeze({ length: 12, width: 3 }),
    cruiser: Object.freeze({ length: 8, width: 3 }),
    "aircraft-carrier": Object.freeze({ length: 10, width: 3 })
});

const CAPITAL_ROLES = new Set(["cruiser", "aircraft-carrier"]);

export const DEFAULT_OIL_DURATION_MS = 120000;
export const DEFAULT_DRIFTWOOD_DURATION_MS = 90000;
export const DEFAULT_CRATE_DURATION_MS = 60000;
export const DEFAULT_CRATE_PICKUP_RADIUS_TILES = 2.2;

function lookupDef(unitDefs, unitType) {
    if (!unitDefs || !unitType) return null;
    if (unitDefs instanceof Map) return unitDefs.get(unitType) ?? null;
    return unitDefs[unitType] ?? null;
}

/** Resolve canonical naval role id (stripping faction/1950 covers if present). */
export function resolveShipRole(unitType, unitDefs = null) {
    const def = lookupDef(unitDefs, unitType);
    const raw = def?.covers || def?.role || unitType || "";
    const cleaned = String(raw)
        .replace(/^[abc]-1950-/, "")
        .replace(/^[abc]-/, "");
    if (cleaned in SINK_DURATION_BY_ROLE) return cleaned;
    if (unitType && String(unitType).includes("carrier")) return "aircraft-carrier";
    if (unitType && String(unitType).includes("cruiser")) return "cruiser";
    if (unitType && String(unitType).includes("container")) return "container-ship";
    if (unitType && String(unitType).includes("frigate")) return "frigate";
    if (unitType && String(unitType).includes("landing")) return "landing-craft";
    if (unitType && String(unitType).includes("salvage-tug")) return "salvage-tug";
    if (unitType && String(unitType).includes("salvage-pontoon")) return "salvage-pontoon";
    if (unitType && String(unitType).includes("salvage")) return "salvage-barge";
    return "gunboat";
}

/** True iff the ship is a capital ship (cruiser or aircraft carrier) blocked by middle-depth wrecks. */
export function isCapitalShip(unitType, unitDefs = null) {
    return CAPITAL_ROLES.has(resolveShipRole(unitType, unitDefs));
}

/**
 * Navigation class for a naval unit: `"naval-capital"` for cruisers/carriers
 * (blocked by shallow AND middle-depth wrecks), `"naval"` for smaller ships
 * (blocked by shallow wrecks only).
 */
export function navalClassFor(entityOrUnitType, movement = null, unitDefs = null) {
    const mClass = movement?.movementClass ?? entityOrUnitType?.getComponent?.(MovementComponent)?.movementClass ?? "naval";
    if (mClass === "naval-capital") return "naval-capital";
    if (mClass !== "naval") return mClass;
    const unitType = typeof entityOrUnitType === "string"
        ? entityOrUnitType
        : entityOrUnitType?.getComponent?.(UnitComponent)?.unitType ?? "";
    return isCapitalShip(unitType, unitDefs) ? "naval-capital" : "naval";
}

/** Size-appropriate sinking duration in seconds (5..30 s). */
export function sinkDurationForShip(unitType, unitDefs = null) {
    const role = resolveShipRole(unitType, unitDefs);
    return SINK_DURATION_BY_ROLE[role] ?? 8;
}

/** Real oriented hull size in tiles `{ length, width }` for `unitType`. */
export function shipHullDimensionsFor(unitType, unitDefs = null) {
    const role = resolveShipRole(unitType, unitDefs);
    return SHIP_HULL_DIMENSIONS[role] ?? SHIP_HULL_DIMENSIONS.gunboat;
}

/**
 * Choose a fitting sinking style based on the killing hit and match PRNG.
 * Scuttled block ships always flood evenly (bow/stern/roll).
 */
export function pickSinkingStyle({
    unitType = "gunboat",
    lastDamageType = null,
    scuttled = false,
    seed = 1
} = {}) {
    const dmg = String(lastDamageType || "").toLowerCase();
    const role = resolveShipRole(unitType);
    let pool;
    if (scuttled) {
        pool = ["sink-bow", "sink-stern", "sink-roll"];
    } else if (/fire|flame|napalm|burn|laser|incendiary/.test(dmg)) {
        pool = ["sink-burn", "sink-burn", "sink-roll"];
    } else if (/torpedo|mine|ap|armour-piercing|high-explosive|shell|bomb|blast/.test(dmg)) {
        pool = role === "gunboat" || role === "landing-craft"
            ? ["sink-bow", "sink-stern", "sink-roll"]
            : ["sink-break", "sink-bow", "sink-stern", "sink-roll"];
    } else {
        pool = [...SINK_STYLES];
    }
    const rng = createSeededRng(Math.abs(Math.trunc(Number(seed) || 1)) || 1);
    return pool[Math.floor(rng.next() * pool.length)] ?? "sink-bow";
}

/** Pick the matching settled wreck visual state for a sinking style & water depth. */
export function wreckStateFor(sinkStyle, waterDepth) {
    if (waterDepth === WATER_DEPTH.MIDDLE) return "wreck-mid";
    if (sinkStyle === "sink-break") return "wreck-halves";
    if (sinkStyle === "sink-roll") return "wreck-side";
    return "wreck-upright";
}

/**
 * Rasterize a ship's oriented hull footprint centered at `(x, y)` (world pixels)
 * along heading `rotation` (radians) onto water tiles.
 * Returns array of `{ tx, ty, depth }`.
 */
export function computeShipWreckTiles({
    tileMap,
    x,
    y,
    rotation = 0,
    lengthTiles = 3,
    widthTiles = 1
} = {}) {
    if (!tileMap) return [];
    const tileSize = tileMap.tileSize || DEFAULT_TILE_SIZE;
    const len = Math.max(1, Number(lengthTiles) || 1);
    const wid = Math.max(1, Number(widthTiles) || 1);
    const cx = x / tileSize;
    const cy = y / tileSize;
    const cos = Math.cos(rotation);
    const sin = Math.sin(rotation);
    const halfL = len / 2;
    const halfW = wid / 2;
    const radius = Math.ceil(Math.hypot(halfL, halfW)) + 1;
    const minTx = Math.max(0, Math.floor(cx - radius));
    const maxTx = Math.min(tileMap.width - 1, Math.ceil(cx + radius));
    const minTy = Math.max(0, Math.floor(cy - radius));
    const maxTy = Math.min(tileMap.height - 1, Math.ceil(cy + radius));

    const tiles = [];
    for (let ty = minTy; ty <= maxTy; ty++) {
        for (let tx = minTx; tx <= maxTx; tx++) {
            if (tileMap.getTerrain(tx, ty) !== TERRAIN.WATER) continue;
            const dx = tx + 0.5 - cx;
            const dy = ty + 0.5 - cy;
            // Project tile center into hull-local coordinates (along = length, across = width)
            const along = dx * cos + dy * sin;
            const across = -dx * sin + dy * cos;
            if (Math.abs(along) <= halfL && Math.abs(across) <= halfW) {
                tiles.push({ tx, ty, depth: waterDepthAt(tileMap, tx, ty) });
            }
        }
    }

    // Guarantee at least the anchor tile if it is water.
    if (tiles.length === 0) {
        const ax = Math.floor(cx);
        const ay = Math.floor(cy);
        if (tileMap.inBounds(ax, ay) && tileMap.getTerrain(ax, ay) === TERRAIN.WATER) {
            tiles.push({ tx: ax, ty: ay, depth: waterDepthAt(tileMap, ax, ay) });
        }
    }
    return tiles;
}

/** Permanent neutral wreck settled on shallow or middle-depth sea bottom (NV13). */
export class ShipWreckComponent extends Component {
    constructor({
        shipType = "gunboat",
        faction = "factionA",
        owner = null,
        sinkStyle = "sink-bow",
        wreckState = "wreck-upright",
        rotation = 0,
        lengthTiles = 3,
        widthTiles = 1,
        waterDepth = WATER_DEPTH.SHALLOW,
        blockLevel = 1,
        tiles = [],
        providesCover = true,
        scuttled = false,
        salvageSteel = 0,
        createdAtMs = 0,
        cleared = false
    } = {}) {
        super();
        this.shipType = shipType;
        this.faction = faction;
        this.owner = owner ?? null;
        this.sinkStyle = sinkStyle;
        this.wreckState = wreckState;
        this.rotation = Number(rotation) || 0;
        this.lengthTiles = Math.max(1, Number(lengthTiles) || 1);
        this.widthTiles = Math.max(1, Number(widthTiles) || 1);
        this.waterDepth = Number(waterDepth) || WATER_DEPTH.SHALLOW;
        this.blockLevel = Math.max(0, Math.min(2, Math.trunc(Number(blockLevel) || 0)));
        this.tiles = Array.isArray(tiles)
            ? tiles.map((t) => ({ tx: Math.trunc(t.tx), ty: Math.trunc(t.ty), depth: Number(t.depth) || WATER_DEPTH.SHALLOW }))
            : [];
        this.providesCover = Boolean(providesCover);
        this.scuttled = Boolean(scuttled);
        this.salvageSteel = Math.max(0, Math.trunc(Number(salvageSteel) || 0));
        this.createdAtMs = Number(createdAtMs) || 0;
        this.cleared = Boolean(cleared);
    }

    toJSON() {
        return {
            shipType: this.shipType,
            faction: this.faction,
            owner: this.owner,
            sinkStyle: this.sinkStyle,
            wreckState: this.wreckState,
            rotation: this.rotation,
            lengthTiles: this.lengthTiles,
            widthTiles: this.widthTiles,
            waterDepth: this.waterDepth,
            blockLevel: this.blockLevel,
            tiles: this.tiles.map((t) => ({ tx: t.tx, ty: t.ty, depth: t.depth })),
            providesCover: this.providesCover,
            scuttled: this.scuttled,
            salvageSteel: this.salvageSteel,
            createdAtMs: this.createdAtMs,
            cleared: this.cleared
        };
    }

    static fromJSON(data = {}) {
        return new ShipWreckComponent(data);
    }
}

/** Floating oil slick, driftwood, or recoverable supply crate left by a sinking ship (NV13). */
export class SeaDebrisComponent extends Component {
    constructor({
        kind = "driftwood",
        resource = null,
        amount = 0,
        owner = null,
        createdAtMs = 0,
        durationMs = DEFAULT_DRIFTWOOD_DURATION_MS,
        variant = 0
    } = {}) {
        super();
        this.kind = kind;
        this.resource = resource ?? null;
        this.amount = Math.max(0, Math.trunc(Number(amount) || 0));
        this.owner = owner ?? null;
        this.createdAtMs = Number(createdAtMs) || 0;
        this.durationMs = Math.max(0, Number(durationMs) || 0);
        this.variant = Math.trunc(Number(variant) || 0);
    }

    toJSON() {
        return {
            kind: this.kind,
            resource: this.resource,
            amount: this.amount,
            owner: this.owner,
            createdAtMs: this.createdAtMs,
            durationMs: this.durationMs,
            variant: this.variant
        };
    }

    static fromJSON(data = {}) {
        return new SeaDebrisComponent(data);
    }
}

/** Rebuild `tileMap.shipWreckMask` from every active `ShipWreckComponent` in `world`. */
export function rebuildTileMapShipWrecks(world, tileMap) {
    if (!tileMap || typeof tileMap.rebuildShipWreckMask !== "function") return;
    const wrecks = [];
    for (const e of world?.entities || []) {
        if (!e || !e.active || e.destroyed) continue;
        const w = e.getComponent?.(ShipWreckComponent);
        if (!w || w.cleared || w.blockLevel <= 0) continue;
        wrecks.push(w);
    }
    tileMap.rebuildShipWreckMask(wrecks);
}

/**
 * Deterministic ECS system turning completed sinking ships into permanent wrecks
 * (shallow = blocks all ships + soldier cover, middle = blocks capital ships only,
 * deep = gone) and spawning oil, driftwood, and pickup crates.
 */
export class ShipWreckSystem extends System {
    constructor(world, {
        tileMap = null,
        nav = null,
        match = null,
        unitDefs = null,
        seed = 1
    } = {}) {
        super(world);
        // Runs right after NavalCombatSystem (3.55) and before UnitDeathSystem (3.6).
        this.priority = 3.56;
        this.tileMap = tileMap;
        this.nav = nav;
        this.match = match;
        this.unitDefs = unitDefs;
        this.seed = seed;
        this._spawnSeq = 0;
    }

    matchesEntity(entity) {
        return Boolean(
            entity.hasComponent("SinkingShipComponent")
            || entity.hasComponent(ShipWreckComponent)
            || entity.hasComponent(SeaDebrisComponent)
        );
    }

    /** Spawn oil slick, driftwood, and 1-3 pickup crates (steel or food) at `(x, y)`. */
    _spawnDebris(x, y, shipType, createdAtMs) {
        const role = resolveShipRole(shipType, this.unitDefs);
        const crateCount = CAPITAL_ROLES.has(role) || role === "container-ship" ? 3 : (role === "frigate" ? 2 : 1);
        const rng = createSeededRng((Math.abs(Math.trunc(Number(this.seed) || 1)) + (++this._spawnSeq) * 9973) || 1);
        const tileSize = this.tileMap?.tileSize || DEFAULT_TILE_SIZE;

        // Oil slick
        const oil = this.world.createEntity();
        oil.addComponent(new TransformComponent(x, y, rng.next() * Math.PI * 2));
        oil.addComponent(new SeaDebrisComponent({
            kind: "oil",
            createdAtMs,
            durationMs: DEFAULT_OIL_DURATION_MS,
            variant: Math.floor(rng.next() * 3)
        }));
        this.world.refreshEntity?.(oil);

        // Driftwood cluster
        const wood = this.world.createEntity();
        const wx = x + (rng.next() - 0.5) * tileSize * 1.4;
        const wy = y + (rng.next() - 0.5) * tileSize * 1.4;
        wood.addComponent(new TransformComponent(wx, wy, rng.next() * Math.PI * 2));
        wood.addComponent(new SeaDebrisComponent({
            kind: "driftwood",
            createdAtMs,
            durationMs: DEFAULT_DRIFTWOOD_DURATION_MS,
            variant: Math.floor(rng.next() * 3)
        }));
        this.world.refreshEntity?.(wood);

        // Recoverable crates (steel or food)
        for (let i = 0; i < crateCount; i++) {
            const crate = this.world.createEntity();
            const ang = (i / Math.max(1, crateCount)) * Math.PI * 2 + rng.next() * 0.6;
            const dist = tileSize * (0.65 + rng.next() * 0.75);
            const resource = i % 2 === 0 ? "steel" : "food";
            const amount = resource === "steel" ? 35 : 25;
            crate.addComponent(new TransformComponent(x + Math.cos(ang) * dist, y + Math.sin(ang) * dist, ang));
            crate.addComponent(new SeaDebrisComponent({
                kind: "crate",
                resource,
                amount,
                createdAtMs,
                durationMs: DEFAULT_CRATE_DURATION_MS,
                variant: i % 3
            }));
            this.world.refreshEntity?.(crate);
        }
    }

    /** Settle a completed sinking ship on the seabed (or vanish in deep water). */
    settleShip(shipEntity) {
        const sinking = shipEntity.getComponent?.("SinkingShipComponent");
        const transform = shipEntity.getComponent?.(TransformComponent);
        if (!sinking || sinking.wreckSpawned || !transform) return null;
        sinking.wreckSpawned = true;
        shipEntity.active = false;

        const nowMs = this.world?.simTimeMs ?? 0;
        const unit = shipEntity.getComponent?.(UnitComponent);
        const shipType = sinking.shipType || unit?.unitType || "gunboat";
        const faction = sinking.faction || unit?.faction || "factionA";
        const rotation = Number.isFinite(sinking.initialRotation) ? sinking.initialRotation : transform.rotation;

        this._spawnDebris(transform.x, transform.y, shipType, nowMs);

        if (!this.tileMap) return null;
        const dims = shipHullDimensionsFor(shipType, this.unitDefs);
        const allTiles = computeShipWreckTiles({
            tileMap: this.tileMap,
            x: transform.x,
            y: transform.y,
            rotation,
            lengthTiles: dims.length,
            widthTiles: dims.width
        });

        const shallowTiles = allTiles.filter((t) => t.depth === WATER_DEPTH.SHALLOW);
        const middleTiles = allTiles.filter((t) => t.depth === WATER_DEPTH.MIDDLE);

        if (shallowTiles.length === 0 && middleTiles.length === 0) {
            // Deep water: ship sinks out of the way, only oil/driftwood/crates remain.
            return null;
        }

        const isShallow = shallowTiles.length > 0;
        const wreckTiles = isShallow ? allTiles.filter((t) => t.depth <= WATER_DEPTH.MIDDLE) : middleTiles;
        const blockLevel = isShallow ? 1 : 2;
        const waterDepth = isShallow ? WATER_DEPTH.SHALLOW : WATER_DEPTH.MIDDLE;
        const def = lookupDef(this.unitDefs, shipType);
        const steelCost = Math.max(0, Number(def?.costs?.steel) || 0);
        const salvageSteel = Math.max(20, Math.floor(steelCost * 0.35));

        const wreckEntity = this.world.createEntity();
        wreckEntity.addComponent(new TransformComponent(transform.x, transform.y, rotation));
        const wreckComp = new ShipWreckComponent({
            shipType,
            faction,
            owner: null,
            sinkStyle: sinking.sinkStyle || "sink-bow",
            wreckState: wreckStateFor(sinking.sinkStyle || "sink-bow", waterDepth),
            rotation,
            lengthTiles: dims.length,
            widthTiles: dims.width,
            waterDepth,
            blockLevel,
            tiles: wreckTiles,
            providesCover: isShallow,
            scuttled: Boolean(sinking.scuttled),
            salvageSteel,
            createdAtMs: nowMs,
            cleared: false
        });
        wreckEntity.addComponent(wreckComp);
        this.world.refreshEntity?.(wreckEntity);

        // Rebuild mask & refresh NavMap only across the affected rectangle.
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const t of wreckTiles) {
            if (t.tx < minX) minX = t.tx;
            if (t.ty < minY) minY = t.ty;
            if (t.tx > maxX) maxX = t.tx;
            if (t.ty > maxY) maxY = t.ty;
        }
        rebuildTileMapShipWrecks(this.world, this.tileMap);
        const nav = this.nav || this.world?.pathfindingSystem?.nav || null;
        if (nav && minX <= maxX && minY <= maxY) {
            nav.refresh(minX, minY, maxX, maxY);
        }
        return wreckEntity;
    }

    /** Permanently clear a ship wreck (e.g. NV15 salvage ship or demolition) and reopen the channel. */
    clearShipWreck(wreckEntity) {
        const w = wreckEntity?.getComponent?.(ShipWreckComponent);
        if (!w || w.cleared) return false;
        w.cleared = true;
        wreckEntity.active = false;

        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const t of w.tiles) {
            if (t.tx < minX) minX = t.tx;
            if (t.ty < minY) minY = t.ty;
            if (t.tx > maxX) maxX = t.tx;
            if (t.ty > maxY) maxY = t.ty;
        }
        rebuildTileMapShipWrecks(this.world, this.tileMap);
        const nav = this.nav || this.world?.pathfindingSystem?.nav || null;
        if (nav && minX <= maxX && minY <= maxY) {
            nav.refresh(minX, minY, maxX, maxY);
        }
        return true;
    }

    /** Shift wreck tile footprints and rebuild occupancy after `TileMap.grow`. */
    onMapGrow(shift) {
        if (!shift) return;
        for (const e of this.world?.entities || []) {
            if (!e || !e.active || e.destroyed) continue;
            const w = e.getComponent?.(ShipWreckComponent);
            if (!w || w.cleared) continue;
            for (const t of w.tiles) {
                t.tx += shift.dx;
                t.ty += shift.dy;
            }
        }
        rebuildTileMapShipWrecks(this.world, this.tileMap);
    }

    update() {
        const nowMs = this.world?.simTimeMs ?? 0;
        const tileSize = this.tileMap?.tileSize || DEFAULT_TILE_SIZE;
        const pickupPx = DEFAULT_CRATE_PICKUP_RADIUS_TILES * tileSize;

        // 1. Settle any ship whose sinking just finished.
        for (const e of [...(this.world?.entities || [])]) {
            if (!e || e.destroyed) continue;
            const sinking = e.getComponent?.("SinkingShipComponent");
            if (sinking && sinking.complete && !sinking.wreckSpawned) {
                this.settleShip(e);
            }
        }

        // 2. Collect crates & expire timed oil/driftwood/crate debris.
        const collectors = [];
        for (const e of this.world?.entities || []) {
            if (!e || !e.active || e.destroyed) continue;
            const unit = e.getComponent?.(UnitComponent);
            const health = e.getComponent?.(HealthComponent);
            const pos = e.getComponent?.(TransformComponent);
            if (!unit || !pos || health?.isDead) continue;
            if (e.getComponent?.("SinkingShipComponent")) continue;
            const side = sideOf(e);
            if (side) collectors.push({ side, x: pos.x, y: pos.y });
        }

        for (const e of [...(this.world?.entities || [])]) {
            if (!e || !e.active || e.destroyed) continue;
            const d = e.getComponent?.(SeaDebrisComponent);
            if (!d) continue;
            const age = Math.max(0, nowMs - d.createdAtMs);
            if (d.durationMs > 0 && age >= d.durationMs) {
                e.active = false;
                continue;
            }
            if (d.kind === "crate" && d.resource && d.amount > 0) {
                const pos = e.getComponent?.(TransformComponent);
                if (!pos) continue;
                const hit = collectors.find((c) => Math.hypot(c.x - pos.x, c.y - pos.y) <= pickupPx);
                if (hit) {
                    if (this.match) {
                        addFactionResource(this.match, hit.side, d.resource, d.amount);
                    }
                    e.active = false;
                }
            }
        }
    }
}
