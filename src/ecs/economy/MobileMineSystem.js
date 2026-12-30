/**
 * Mobile mine vehicle system: unpack on a solid strip-mine seam for good and
 * dig that patch into its own store, off-grid (EC13, EC19, EC20, EC23 / Q63).
 *
 * A patch of seam (`pocketId`) takes one mine, own or rival. Normal skirmish
 * seams never run out: digging takes nothing away, and output is governed by
 * the patch's richness (`yieldPerMinute`, around 90/min), the mine's store
 * capacity, and the trucks hauling it away. Scripted `finite: true` sites
 * still deplete down to bare rock.
 *
 * The oil rig (`oil-rig`, EC51) follows the same rules on an oil seep: one rig
 * per seep, for good, pumping diesel for the whole match. Mines are refused on
 * seeps and rigs on seams. A rig that is destroyed burns (OilFireSystem).
 *
 * Pure deterministic module: zero DOM, PIXI, wall-clock timers, or Math.random().
 */

import { DEFAULT_TILE_SIZE, TILE_FLAGS } from "../../map/TileMap.js";
import {
    DEFAULT_MINING_RULES,
    findSeamUnpackAnchor,
    getPocketYieldPerMinute,
    harvestSeamTile,
    isFiniteStripMineSite,
    queryFreeSeamTile
} from "../../map/stripMines.js";
import { getOilSeepYieldPerMinute, pumpOilSeep, queryFreeDieselSeepTile } from "../../map/mapFeatures.js";
import { startOilFire } from "../combat/OilFireSystem.js";
import { Component, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../Component.js";
import { System } from "../System.js";
import { sideOf } from "../combat/targeting.js";

export const MOBILE_MINE_UNIT_ID = "mobile-mine";
export const OIL_RIG_UNIT_ID = "oil-rig";
export const SOLID_SEAM_RESOURCES = Object.freeze(["steel", "concrete", "copper"]);
export const DEFAULT_MOBILE_MINE_CAPACITY = 60;
/** With the interval 90 a minute, about what a headquarters and two factories spend while they build without a break. */
export const DEFAULT_MOBILE_MINE_DIG_PER_MINUTE = 90;
export const DEFAULT_MOBILE_MINE_DIG_INTERVAL_MS = 2000;
export const DEFAULT_MOBILE_MINE_DIG_RATE = 3; // 3 per 2000ms = 90/min

export const MOBILE_MINE_REASONS = Object.freeze({
    OK: "ok",
    NOT_A_MOBILE_MINE: "not-a-mobile-mine",
    DEAD: "dead",
    ALREADY_UNPACKED: "already-unpacked",
    STAYS_UNPACKED: "stays-unpacked",
    OIL_SEEP_FORBIDDEN: "oil-seep-forbidden",
    NOT_A_SEEP: "not-a-seep",
    SEAM_FORBIDDEN: "seam-forbidden",
    SEEP_OCCUPIED: "seep-occupied",
    RIG_ALREADY_UNPACKED: "rig-already-unpacked",
    RIG_STAYS_UNPACKED: "rig-stays-unpacked",
    NOT_A_SEAM: "not-a-seam",
    SEAM_DEPLETED: "seam-depleted",
    SEAM_OCCUPIED: "seam-occupied",
    UNSUPPORTED_RESOURCE: "unsupported-resource",
    UNEVEN_GROUND: "uneven-ground",
    RAMP_FORBIDDEN: "ramp-forbidden"
});

/**
 * Component attached to `mobile-mine` and `oil-rig` vehicles; on a rig
 * `stripMineId` is the id of its seep. All fields are plain JSON
 * values so SaveLoad.js serializes and restores unpacked mines losslessly.
 */
export class MobileMineComponent extends Component {
    constructor(options = {}) {
        super();
        this.unitType = options.unitType ?? MOBILE_MINE_UNIT_ID;
        this.unpacked = Boolean(options.unpacked);
        this.seamTileX = options.seamTileX ?? null;
        this.seamTileY = options.seamTileY ?? null;
        this.stripMineId = options.stripMineId ?? null;
        this.pocketId = options.pocketId ?? null;
        this.resourceType = options.resourceType ?? null;
        this.storeCapacity = Math.max(1, options.storeCapacity ?? DEFAULT_MOBILE_MINE_CAPACITY);
        this.storedAmount = Math.max(0, options.storedAmount ?? 0);
        this.digRate = Math.max(1, options.digRate ?? DEFAULT_MOBILE_MINE_DIG_RATE);
        this.digIntervalMs = Math.max(0, options.digIntervalMs ?? DEFAULT_MOBILE_MINE_DIG_INTERVAL_MS);
        this.digCarry = Number.isFinite(options.digCarry) ? Math.max(0, options.digCarry) : 0;
        this.yieldPerMinute = Number.isFinite(options.yieldPerMinute) && options.yieldPerMinute > 0
            ? options.yieldPerMinute
            : null;
        this.exhausted = Boolean(options.exhausted);
        this.piped = Boolean(options.piped); // a pipe takes what a rig pumps, so no tanker comes (TransportSystem)
        this.explicitCapacity = Boolean(options.explicitCapacity || options.storeCapacity !== undefined);
        this.explicitDigRate = Boolean(options.explicitDigRate || options.digRate !== undefined);
        this.explicitInterval = Boolean(options.explicitInterval || options.digIntervalMs !== undefined);
        this.lastDigTime = options.lastDigTime ?? -this.digIntervalMs;
        this.powerRequired = 0; // Runs off-grid (Q63)
        this.navWidth = 2; // 2x vehicle
        const initialState = options.state === "seam_depleted"
            ? (this.storedAmount >= this.storeCapacity ? "full" : "unpacked")
            : options.state;
        this.state = initialState ?? (this.unpacked ? "unpacked" : "mobile"); // mobile | unpacked | full | destroyed
    }

    isFull() {
        return this.storedAmount >= this.storeCapacity;
    }

    isEmpty() {
        return this.storedAmount <= 0;
    }

    canDig(now = this.simNow()) {
        return (now - this.lastDigTime) >= this.digIntervalMs;
    }

    /** The map grew: the mine stays on the same ground. */
    shiftPosition(shift) {
        if (this.seamTileX !== null) this.seamTileX += shift.dx;
        if (this.seamTileY !== null) this.seamTileY += shift.dy;
    }

    /** Nothing more to dig on a finite site and nothing left to fetch. */
    isSpent() {
        return Boolean(this.exhausted && this.isEmpty());
    }
    getLoadPercentage() {
        return this.storeCapacity > 0 ? Math.min(1, this.storedAmount / this.storeCapacity) : 0;
    }
}

/** True iff `entity` is a mobile mine or an oil rig. */
export function isMobileMineEntity(entity) {
    if (!entity || entity.destroyed) return false;
    if (entity.getComponent(MobileMineComponent)) return true;
    const unit = entity.getComponent(UnitComponent);
    return Boolean(unit && unit.unitType === MOBILE_MINE_UNIT_ID);
}

/** True iff `entity` is an oil rig, packed or not. */
export function isOilRigEntity(entity) {
    return Boolean(entity && !entity.destroyed && isOilRig(entity.getComponent(MobileMineComponent)));
}

function isOilRig(mine) {
    return mine?.unitType === OIL_RIG_UNIT_ID;
}

function isTileOnDieselSeep(dieselSeeps, tx, ty) {
    if (!Array.isArray(dieselSeeps) || dieselSeeps.length === 0) return false;
    for (const seep of dieselSeeps) {
        if (!seep) continue;
        if (seep.seepTile && seep.seepTile.x === tx && seep.seepTile.y === ty) return true;
        if (Array.isArray(seep.tiles)) {
            for (const tile of seep.tiles) {
                if (tile && tile.x === tx && tile.y === ty) return true;
            }
        }
        if (
            Number.isInteger(seep.x) && Number.isInteger(seep.y) &&
            Number.isInteger(seep.width) && Number.isInteger(seep.height) &&
            tx >= seep.x && tx < seep.x + seep.width &&
            ty >= seep.y && ty < seep.y + seep.height
        ) {
            return true;
        }
    }
    return false;
}

/** True iff another active unpacked mobile mine, own or rival, holds this patch of seam. */
export function isSeamPocketOccupied(world, stripMineId, pocketId, excludeEntityId = null) {
    if (!world || !world.entities) return false;
    for (const entity of world.entities) {
        if (!entity || !entity.active || entity.destroyed) continue;
        if (excludeEntityId !== null && entity.id === excludeEntityId) continue;
        const mine = entity.getComponent(MobileMineComponent);
        if (mine && mine.unpacked && mine.stripMineId === stripMineId && mine.pocketId === pocketId) return true;
    }
    return false;
}

/** True iff an active unpacked oil rig, own or rival, stands on this seep. */
export function isSeepOccupied(world, seepId, excludeEntityId = null) {
    return isSeamPocketOccupied(world, seepId, null, excludeEntityId);
}

/**
 * The tile an unpacked mine digs next. On endless sites (EC23 default) this
 * heals any legacy depletion flags from older saves and never returns null.
 * On `finite: true` scripted sites it walks the remaining ore tiles of the patch.
 */
export function nextSeamTile(site, mine) {
    if (!site || !Array.isArray(site.seamTiles)) return null;
    if (!isFiniteStripMineSite(site)) {
        let fallback = null;
        for (const seam of site.seamTiles) {
            if (!seam || seam.pocketId !== mine.pocketId) continue;
            if (seam.x === mine.seamTileX && seam.y === mine.seamTileY) {
                seam.depleted = false;
                if (seam.surface === "rock") seam.surface = seam.resourceType;
                if (!(seam.amount > 0)) seam.amount = Math.max(1, seam.maxAmount || 1);
                return seam;
            }
            if (!fallback) fallback = seam;
        }
        if (fallback) {
            fallback.depleted = false;
            if (fallback.surface === "rock") fallback.surface = fallback.resourceType;
            if (!(fallback.amount > 0)) fallback.amount = Math.max(1, fallback.maxAmount || 1);
        }
        return fallback;
    }
    let next = null;
    for (const seam of site.seamTiles) {
        if (seam.pocketId !== mine.pocketId || seam.depleted || seam.amount <= 0) continue;
        if (seam.x === mine.seamTileX && seam.y === mine.seamTileY) return seam;
        if (!next) next = seam;
    }
    return next;
}
/**
 * Validate whether `entity` can unpack at tile `(tx, ty)` (defaults to its
 * current transform tile). A mine that was destroyed frees its patch.
 */
export function canUnpackMobileMine({
    entity,
    world = null,
    stripMines = [],
    dieselSeeps = [],
    tx = null,
    ty = null,
    tileSize = DEFAULT_TILE_SIZE,
    tileMap = null
}) {
    const transform = entity?.getComponent(TransformComponent);
    const ex = Math.floor((transform?.x || 0) / tileSize);
    const ey = Math.floor((transform?.y || 0) / tileSize);
    const tileX = tx !== null ? Math.floor(tx) : ex;
    const tileY = ty !== null ? Math.floor(ty) : ey;

    if (!isMobileMineEntity(entity)) {
        return { valid: false, reason: MOBILE_MINE_REASONS.NOT_A_MOBILE_MINE, tx: tileX, ty: tileY };
    }

    const health = entity.getComponent(HealthComponent);
    if (health && (health.isDead || health.currentHealth <= 0)) {
        return { valid: false, reason: MOBILE_MINE_REASONS.DEAD, tx: tileX, ty: tileY };
    }

    const mine = entity.getComponent(MobileMineComponent);
    if (mine && mine.unpacked) {
        return { valid: false, reason: MOBILE_MINE_REASONS.ALREADY_UNPACKED, tx: tileX, ty: tileY };
    }

    const rig = isOilRig(mine);
    const movement = entity.getComponent(MovementComponent);
    const movementClass = movement?.movementClass || "tracked";
    const navWidth = movement?.navWidth ?? mine?.navWidth ?? 2;

    if (tileMap && tileMap.inBounds(tileX, tileY)) {
        if (tileMap.hasFlag(tileX, tileY, TILE_FLAGS.RAMP)) {
            return { valid: false, reason: MOBILE_MINE_REASONS.RAMP_FORBIDDEN, tx: tileX, ty: tileY };
        }
        // Prevent unpacking across a cliff rim onto a different elevation level
        if (tileMap.inBounds(ex, ey)) {
            if (tileMap.getElevation(ex, ey) !== tileMap.getElevation(tileX, tileY)) {
                return { valid: false, reason: MOBILE_MINE_REASONS.UNEVEN_GROUND, tx: tileX, ty: tileY };
            }
            if (
                Math.abs(ex - tileX) <= 1
                && Math.abs(ey - tileY) <= 1
                && (ex !== tileX || ey !== tileY)
                && !tileMap.canMoveBetween(ex, ey, tileX, tileY, movementClass, { ignoreOccupancy: true })
            ) {
                return { valid: false, reason: MOBILE_MINE_REASONS.UNEVEN_GROUND, tx: tileX, ty: tileY };
            }
        }
    }

    if (rig) return canUnpackOilRig({ entity, world, stripMines, dieselSeeps, tileX, tileY });

    // Oil is for the rig
    if (isTileOnDieselSeep(dieselSeeps, tileX, tileY)) {
        return { valid: false, reason: MOBILE_MINE_REASONS.OIL_SEEP_FORBIDDEN, tx: tileX, ty: tileY };
    }

    const query = queryFreeSeamTile(
        stripMines,
        tileX,
        tileY,
        (x, y, site, seam) => isSeamPocketOccupied(world, site.id, seam.pocketId, entity.id)
    );
    if (!query.free) {
        let reason = MOBILE_MINE_REASONS.NOT_A_SEAM;
        if (query.reason === "depleted") reason = MOBILE_MINE_REASONS.SEAM_DEPLETED;
        else if (query.reason === "occupied") reason = MOBILE_MINE_REASONS.SEAM_OCCUPIED;
        return { valid: false, reason, tx: tileX, ty: tileY, site: query.site, seam: query.seam };
    }

    if (!SOLID_SEAM_RESOURCES.includes(query.resourceType)) {
        return { valid: false, reason: MOBILE_MINE_REASONS.UNSUPPORTED_RESOURCE, tx: tileX, ty: tileY };
    }

    let anchor = null;
    if (tileMap) {
        anchor = findSeamUnpackAnchor(tileMap, tileX, tileY, navWidth, { movementClass });
        if (!anchor) {
            return {
                valid: false,
                reason: MOBILE_MINE_REASONS.UNEVEN_GROUND,
                tx: tileX,
                ty: tileY,
                site: query.site,
                seam: query.seam
            };
        }
    }

    return {
        valid: true,
        reason: MOBILE_MINE_REASONS.OK,
        tx: tileX,
        ty: tileY,
        site: query.site,
        seam: query.seam,
        resourceType: query.resourceType,
        pocketId: query.seam?.pocketId ?? null,
        anchor
    };
}

function canUnpackOilRig({ entity, world, stripMines, dieselSeeps, tileX, tileY }) {
    const query = queryFreeDieselSeepTile(dieselSeeps, tileX, tileY, (x, y, seep) => isSeepOccupied(world, seep.id, entity.id));
    if (query.free) {
        return {
            valid: true, reason: MOBILE_MINE_REASONS.OK, tx: tileX, ty: tileY,
            site: query.seep, seam: null, resourceType: query.resourceType, pocketId: null
        };
    }
    let reason = MOBILE_MINE_REASONS.NOT_A_SEEP;
    if (query.reason === "occupied") reason = MOBILE_MINE_REASONS.SEEP_OCCUPIED;
    else if (query.reason === "depleted") reason = MOBILE_MINE_REASONS.SEAM_DEPLETED;
    else if (queryFreeSeamTile(stripMines, tileX, tileY).seam) reason = MOBILE_MINE_REASONS.SEAM_FORBIDDEN;
    return { valid: false, reason, tx: tileX, ty: tileY, site: query.seep, seam: null };
}

/**
 * Unpack a mobile mine onto a free solid seam tile, or an oil rig onto a free seep.
 * Runs off-grid (`powerRequired = 0`) and begins digging into its own store.
 */
export function unpackMobileMine({
    entity,
    world = null,
    stripMines = [],
    dieselSeeps = [],
    tx = null,
    ty = null,
    tileSize = DEFAULT_TILE_SIZE,
    tileMap = null,
    now = world?.simTimeMs ?? 0,
    onEvent = null
}) {
    const check = canUnpackMobileMine({ entity, world, stripMines, dieselSeeps, tx, ty, tileSize, tileMap });
    if (!check.valid) {
        if (typeof onEvent === "function") {
            onEvent({
                type: "mobile-mine:unpack_failed",
                entityId: entity?.id ?? null,
                reason: check.reason,
                tx: check.tx,
                ty: check.ty
            });
        }
        return { ok: false, reason: check.reason, check };
    }

    let mine = entity.getComponent(MobileMineComponent);
    if (!mine) {
        mine = new MobileMineComponent();
        entity.addComponent(mine);
        if (world && typeof world.refreshEntity === "function") {
            world.refreshEntity(entity);
        }
    }

    const movement = entity.getComponent(MovementComponent);
    if (movement) movement.stop();

    const transform = entity.getComponent(TransformComponent);
    if (transform) {
        if (check.anchor) {
            // Snap the 2x2 footprint squarely onto a level non-ramp anchor (zero cliff overhang)
            transform.x = check.anchor.x;
            transform.y = check.anchor.y;
        } else {
            transform.x = (check.tx + 0.5) * tileSize;
            transform.y = (check.ty + 0.5) * tileSize;
        }
    }

    mine.unpacked = true;
    mine.seamTileX = check.tx;
    mine.seamTileY = check.ty;
    mine.stripMineId = check.site.id;
    mine.pocketId = check.pocketId;
    mine.resourceType = check.resourceType;
    mine.yieldPerMinute = isOilRig(mine)
        ? getOilSeepYieldPerMinute(check.site)
        : getPocketYieldPerMinute(check.site, check.pocketId);
    mine.exhausted = false;
    mine.powerRequired = 0;
    mine.lastDigTime = now;
    mine.state = mine.isFull() ? "full" : "unpacked";
    entity.deployed = true;

    const event = {
        type: "mobile-mine:unpacked",
        entityId: entity.id,
        stripMineId: mine.stripMineId,
        pocketId: mine.pocketId,
        resourceType: mine.resourceType,
        tx: check.tx,
        ty: check.ty
    };
    if (typeof onEvent === "function") onEvent(event);

    return { ok: true, reason: MOBILE_MINE_REASONS.OK, check };
}

/**
 * Where a mine told to unpack would do so: the tile under its middle, or the
 * nearest valid seam or seep tile that the 2x vehicle also covers. When there is none,
 * the tile and reason that say most about why not.
 */
export function findUnpackTile({ entity, world, stripMines, dieselSeeps, tileSize = DEFAULT_TILE_SIZE, tileMap = null }) {
    const { x, y } = entity.getComponent(TransformComponent);
    const cx = Math.floor(x / tileSize);
    const cy = Math.floor(y / tileSize);
    const tiles = [];
    for (let ty = cy - 1; ty <= cy + 1; ty++) {
        for (let tx = cx - 1; tx <= cx + 1; tx++) {
            const dx = (tx + 0.5) * tileSize - x;
            const dy = (ty + 0.5) * tileSize - y;
            tiles.push({ tx, ty, distance: dx * dx + dy * dy });
        }
    }
    tiles.sort((a, b) => a.distance - b.distance || a.ty - b.ty || a.tx - b.tx);
    let refused = null;
    for (const { tx, ty } of tiles) {
        const check = canUnpackMobileMine({ entity, world, stripMines, dieselSeeps, tx, ty, tileSize, tileMap });
        if (check.valid) return check;
        if (
            !refused
            || refused.reason === MOBILE_MINE_REASONS.NOT_A_SEAM
            || refused.reason === MOBILE_MINE_REASONS.NOT_A_SEEP
            || (refused.reason === MOBILE_MINE_REASONS.UNEVEN_GROUND && check.reason !== MOBILE_MINE_REASONS.NOT_A_SEAM && check.reason !== MOBILE_MINE_REASONS.NOT_A_SEEP)
        ) {
            refused = check;
        }
    }
    return refused;
}

/**
 * ECS system for mobile mines and oil rigs: unpack orders, digging, filling, and
 * freeing the patch when a mine is destroyed.
 */
export class MobileMineSystem extends System {
    constructor(world, options = {}) {
        super(world);
        this.priority = 0.5; // Before anything moves, so an order to drive off never shows
        this.stripMines = options.stripMines || [];
        this.dieselSeeps = options.dieselSeeps || [];
        this.tileSize = options.tileSize ?? DEFAULT_TILE_SIZE;
        this.pathfinding = options.pathfinding || null;
        this.tileMap = options.tileMap || options.pathfinding?.tileMap || options.pathfinding?.nav?.map || null;
        this.rules = options.rules || DEFAULT_MINING_RULES;
        this.onEvent = options.onEvent || null;
        this.onFiniteTileDepleted = options.onFiniteTileDepleted || null;
    }

    matchesEntity(entity) {
        return Boolean(entity && entity.hasComponent(MobileMineComponent));
    }

    onEntityAdded(entity) {
        const mine = entity?.getComponent(MobileMineComponent);
        if (mine && mine.state === "seam_depleted") {
            mine.state = mine.isFull() ? "full" : "unpacked";
            mine.exhausted = false;
        }
    }

    onEntityRemoved(entity) {
        const mine = entity?.getComponent(MobileMineComponent);
        if (mine) this.release(entity, mine);
    }

    /** The mine is gone: its patch or seep is free again. A rig that was shot leaves a fire there. */
    release(entity, mine) {
        const burns = mine.unpacked && isOilRig(mine) && entity.getComponent(HealthComponent)?.isDead;
        mine.unpacked = false;
        mine.seamTileX = null;
        mine.seamTileY = null;
        mine.stripMineId = null;
        mine.pocketId = null;
        mine.state = "destroyed";
        entity.deployed = false;
        if (burns) startOilFire(this.world, entity.getComponent(TransformComponent), this.rules.rigFire);
    }

    setSites(stripMines = [], dieselSeeps = this.dieselSeeps) {
        this.stripMines = stripMines;
        this.dieselSeeps = dieselSeeps;
    }

    update() {
        if (!this.world) return;
        const now = this.world.simTimeMs ?? 0;

        for (const entity of this.entities) {
            if (!entity || !entity.active || entity.destroyed) continue;
            const mine = entity.getComponent(MobileMineComponent);
            if (!mine) continue;

            // Stop digging and release seam immediately if destroyed
            const health = entity.getComponent(HealthComponent);
            if (health && (health.isDead || health.currentHealth <= 0)) {
                this.release(entity, mine);
                continue;
            }

            if (!sideOf(entity)) {
                if (mine.unpacked && mine.state !== "idle") mine.state = "idle";
                continue;
            }
            this.takeOrders(entity, mine, now);
            if (mine.unpacked) this.dig(entity, mine, now);
        }
    }

    /** Find the nearest free seam tile inside the pit that contains `(tx, ty)`, preferring a reachable 2x2 anchor. */
    findFreeSeamInCurrentPit(entity, tx, ty) {
        const movement = entity.getComponent(MovementComponent);
        const mine = entity.getComponent(MobileMineComponent);
        const navWidth = movement?.navWidth ?? mine?.navWidth ?? 2;
        const movementClass = movement?.movementClass || "tracked";
        const nav = this.pathfinding?.nav || null;
        let fromComponent = -1;
        if (nav) {
            const tr = entity.getComponent(TransformComponent);
            const layer = nav.layer(movementClass, navWidth);
            const half = navWidth / 2;
            const start = layer.nearestFit(
                Math.round((tr?.x || 0) / this.tileSize - half),
                Math.round((tr?.y || 0) / this.tileSize - half)
            );
            if (start >= 0) fromComponent = layer.componentOf(start);
        }

        for (const site of this.stripMines || []) {
            if (!site || !Array.isArray(site.seamTiles)) continue;
            const inPit = (Array.isArray(site.pitTiles) && site.pitTiles.some((pt) => pt.x === tx && pt.y === ty))
                || (Array.isArray(site.rampTiles) && site.rampTiles.some((rt) => rt.x === tx && rt.y === ty));
            if (!inPit) continue;
            let best = null;
            let bestAnchor = null;
            let bestDist = Infinity;
            for (const seam of site.seamTiles) {
                if (!seam) continue;
                if (isFiniteStripMineSite(site, seam) && (seam.depleted || seam.amount <= 0)) continue;
                if (isSeamPocketOccupied(this.world, site.id, seam.pocketId, entity.id)) continue;
                const anchor = this.tileMap
                    ? findSeamUnpackAnchor(this.tileMap, seam.x, seam.y, navWidth, { nav, movementClass, fromComponent })
                    : null;
                if (this.tileMap && !anchor) continue;
                const d = Math.hypot(seam.x - tx, seam.y - ty);
                if (d < bestDist) {
                    bestDist = d;
                    best = seam;
                    bestAnchor = anchor;
                }
            }
            return best ? { ...best, anchor: bestAnchor } : null;
        }
        return null;
    }

    /** Unpack when told to. Once unpacked, the mine refuses every order: choosing a seam is final. */
    takeOrders(entity, mine, now) {
        const orders = entity.getComponent(CommandComponent);
        const movement = entity.getComponent(MovementComponent);
        let command = orders?.currentCommand ?? null;

        if (mine.unpacked) {
            if (!command && !movement?.isMoving) return;
            movement?.stop();
            orders?.clearCommands();
            entity.deployed = true;
            const [already, stays] = isOilRig(mine)
                ? [MOBILE_MINE_REASONS.RIG_ALREADY_UNPACKED, MOBILE_MINE_REASONS.RIG_STAYS_UNPACKED]
                : [MOBILE_MINE_REASONS.ALREADY_UNPACKED, MOBILE_MINE_REASONS.STAYS_UNPACKED];
            this.refuse(entity, command === "deploy" ? already : stays);
            return;
        }

        // Advance queued `move -> deploy` order automatically once the mine reaches the seam or stops
        if (command === "move" && orders?.commandQueue?.[0]?.command === "deploy") {
            const sites = { stripMines: this.stripMines, dieselSeeps: this.dieselSeeps, tileMap: this.tileMap };
            const queuedTarget = orders.commandQueue[0].target || {};
            const near = findUnpackTile({ entity, world: this.world, ...sites, tileSize: this.tileSize });
            const matchesTarget = near?.valid && (
                !Number.isInteger(queuedTarget.tx)
                || Math.hypot(near.tx - queuedTarget.tx, near.ty - queuedTarget.ty) <= 2
            );
            if (matchesTarget || !movement?.isMoving) {
                movement?.stop();
                orders.nextCommand();
                command = orders.currentCommand;
            }
        }

        if (command !== "deploy") return;

        const target = orders.commandTarget || {};
        orders.clearCommands();
        entity.deployed = false;
        if (target.deployed === false) return;
        const sites = { stripMines: this.stripMines, dieselSeeps: this.dieselSeeps, tileMap: this.tileMap };
        const hasExplicitTile = Number.isInteger(target.tx) && Number.isInteger(target.ty);
        const pick = hasExplicitTile
            ? canUnpackMobileMine({ entity, world: this.world, ...sites, tx: target.tx, ty: target.ty, tileSize: this.tileSize })
            : findUnpackTile({ entity, world: this.world, ...sites, tileSize: this.tileSize });

        // If the player clicked Unpack while standing on a pit floor/ramp away from the wall seam, drive onto that pit's free seam
        if (
            !hasExplicitTile
            && !pick?.valid
            && (pick?.reason === MOBILE_MINE_REASONS.NOT_A_SEAM || pick?.reason === MOBILE_MINE_REASONS.RAMP_FORBIDDEN)
            && !isOilRig(mine)
            && movement
        ) {
            const pitSeam = this.findFreeSeamInCurrentPit(entity, pick.tx, pick.ty);
            if (pitSeam) {
                const gx = pitSeam.anchor ? pitSeam.anchor.x : (pitSeam.x + 0.5) * this.tileSize;
                const gy = pitSeam.anchor ? pitSeam.anchor.y : (pitSeam.y + 0.5) * this.tileSize;
                movement.setTarget(gx, gy);
                orders.issueCommand("move", { x: gx, y: gy }, false);
                orders.issueCommand("deploy", { deployed: true, tx: pitSeam.x, ty: pitSeam.y }, true);
                return;
            }
        }

        const { tx, ty } = hasExplicitTile ? target : pick;
        unpackMobileMine({
            entity, world: this.world, ...sites, tx, ty, tileSize: this.tileSize, now, onEvent: this.onEvent
        });
    }

    refuse(entity, reason) {
        this.emit({ type: "mobile-mine:order_refused", entityId: entity.id, reason });
    }

    emit(event) {
        if (typeof this.onEvent === "function") this.onEvent(event);
    }

    applyMiningRules(mine) {
        if (!this.rules) return;
        if (!mine.explicitCapacity && mine.storeCapacity === DEFAULT_MOBILE_MINE_CAPACITY && Number.isFinite(this.rules.storeCapacity) && this.rules.storeCapacity > 0) {
            mine.storeCapacity = this.rules.storeCapacity;
        }
        if (!mine.explicitInterval && mine.digIntervalMs === DEFAULT_MOBILE_MINE_DIG_INTERVAL_MS && Number.isFinite(this.rules.digIntervalMs) && this.rules.digIntervalMs >= 0) {
            mine.digIntervalMs = this.rules.digIntervalMs;
        }
    }

    dig(entity, mine, now) {
        // Legacy saves may still carry `state: "seam_depleted"` — revive endless mines cleanly.
        if (mine.state === "seam_depleted") {
            mine.state = mine.isFull() ? "full" : "unpacked";
            mine.exhausted = false;
        }
        this.applyMiningRules(mine);

        const rig = isOilRig(mine);
        const site = (rig ? this.dieselSeeps : this.stripMines).find((s) => s.id === mine.stripMineId);
        const finite = rig ? site?.finite === true : isFiniteStripMineSite(site);
        const nextTile = () => {
            if (!rig) return nextSeamTile(site, mine);
            return site && !(finite && site.amount <= 0) ? site.seepTile ?? site : null;
        };

        // Full store: stand still without advancing a dig backlog.
        if (mine.isFull()) {
            mine.lastDigTime = now;
            if (mine.state !== "full") {
                mine.state = "full";
                this.emit({
                    type: "mobile-mine:full",
                    entityId: entity.id,
                    storedAmount: mine.storedAmount,
                    resourceType: mine.resourceType
                });
            }
            return;
        }

        if (mine.exhausted && finite) return;
        if (!mine.canDig(now)) return;

        const seam = nextTile();
        if (!seam) {
            if (finite) mine.exhausted = true;
            return;
        }

        mine.exhausted = false;
        if (!finite) site.depleted = false;

        let want = 0;
        if (mine.explicitDigRate || mine.digRate !== DEFAULT_MOBILE_MINE_DIG_RATE) {
            want = Math.min(mine.digRate, mine.storeCapacity - mine.storedAmount);
        } else {
            const yieldPerMinute = rig
                ? getOilSeepYieldPerMinute(site, this.rules)
                : getPocketYieldPerMinute(site, mine.pocketId, this.rules);
            mine.yieldPerMinute = yieldPerMinute;
            const raw = (yieldPerMinute * Math.max(0, mine.digIntervalMs)) / 60000 + (mine.digCarry || 0);
            const whole = Math.floor(raw + 1e-9);
            mine.digCarry = Math.max(0, raw - whole);
            want = Math.min(whole, mine.storeCapacity - mine.storedAmount);
        }

        if (want > 0 && rig) {
            mine.storedAmount += pumpOilSeep(site, want).pumped;
        } else if (want > 0) {
            const { harvested, depleted } = harvestSeamTile(site, seam.x, seam.y, want);
            mine.storedAmount += harvested;
            if (finite && depleted && typeof this.onFiniteTileDepleted === "function") {
                this.onFiniteTileDepleted(seam.x, seam.y);
            }
        }
        mine.lastDigTime = now;

        if (finite && !nextTile()) {
            mine.exhausted = true;
        } else if (mine.isFull() && mine.state !== "full") {
            mine.state = "full";
            this.emit({
                type: "mobile-mine:full",
                entityId: entity.id,
                storedAmount: mine.storedAmount,
                resourceType: mine.resourceType
            });
        } else if (mine.state === "full" && !mine.isFull()) {
            mine.state = "unpacked";
        }
    }
}
