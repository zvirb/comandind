/**
 * Mobile mine vehicle system: unpack on a solid strip-mine seam for good and
 * dig that patch into its own store, off-grid (EC13, EC19, EC20, EC23 / Q63).
 *
 * A patch of seam (`pocketId`) takes one mine, own or rival. Normal skirmish
 * seams never run out: digging takes nothing away, and output is governed by
 * the patch's richness (`yieldPerMinute`, around 90/min), the mine's store
 * capacity, and the trucks hauling it away. Scripted `finite: true` sites
 * still deplete down to bare rock. The ore lies deep: a mine first digs through
 * plain rock for `rockSeconds` (M54), the same for players and computer players.
 *
 * The oil rig (`oil-rig`, EC51) follows the same rules on an oil seep: one rig
 * per seep, for good, pumping diesel for the whole match. Mines are refused on
 * seeps and rigs on seams. A rig that is destroyed burns (OilFireSystem).
 *
 * Pure deterministic module: zero DOM, PIXI, wall-clock timers, or Math.random().
 */

import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import {
    DEFAULT_MINING_RULES,
    getPocketYieldPerMinute,
    harvestSeamTile,
    isFiniteStripMineSite,
    queryFreeSeamTile
} from "../../map/stripMines.js";
import { getOilSeepYieldPerMinute, pumpOilSeep, queryFreeDieselSeepTile } from "../../map/mapFeatures.js";
import { mineYield } from "./mineLevels.js";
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
    UNSUPPORTED_RESOURCE: "unsupported-resource"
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
        // What comes up with the main material (M53): its own heap and its own loads
        this.byproductType = options.byproductType ?? null;
        this.byproductShare = Number.isFinite(options.byproductShare) ? Math.max(0, options.byproductShare) : 0;
        this.byproductStored = Math.max(0, options.byproductStored ?? 0);
        this.byproductCarry = Number.isFinite(options.byproductCarry) ? Math.max(0, options.byproductCarry) : 0;
        // Stone that comes up with other ore, hauled as concrete (M53): a second heap
        this.stoneType = options.stoneType ?? null;
        this.stoneShare = Number.isFinite(options.stoneShare) ? Math.max(0, options.stoneShare) : 0;
        this.stoneStored = Math.max(0, options.stoneStored ?? 0);
        this.stoneCarry = Number.isFinite(options.stoneCarry) ? Math.max(0, options.stoneCarry) : 0;
        this.exhausted = Boolean(options.exhausted);
        this.oreAtMs = options.oreAtMs ?? 0; // until then it digs through the plain rock on top (M54)
        this.level = options.level ?? 1; // how deep the works run, 1 to 4 (EC46)
        this.deeperMs = options.deeperMs ?? 0; // what is left of the work on the next level
        this.deeperTotalMs = options.deeperTotalMs ?? 0;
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

    /** Still in the plain rock on top of the ore. */
    isInRock(now) {
        return this.unpacked && now < this.oreAtMs;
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
    tileSize = DEFAULT_TILE_SIZE
}) {
    const transform = entity?.getComponent(TransformComponent);
    const tileX = tx !== null ? Math.floor(tx) : Math.floor((transform?.x || 0) / tileSize);
    const tileY = ty !== null ? Math.floor(ty) : Math.floor((transform?.y || 0) / tileSize);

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

    if (isOilRig(mine)) return canUnpackOilRig({ entity, world, stripMines, dieselSeeps, tileX, tileY });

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

    return {
        valid: true,
        reason: MOBILE_MINE_REASONS.OK,
        tx: tileX,
        ty: tileY,
        site: query.site,
        seam: query.seam,
        resourceType: query.resourceType,
        pocketId: query.seam?.pocketId ?? null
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
    now = world?.simTimeMs ?? 0,
    rockMs = 0,
    onEvent = null
}) {
    const check = canUnpackMobileMine({ entity, world, stripMines, dieselSeeps, tx, ty, tileSize });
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
        transform.x = (check.tx + 0.5) * tileSize;
        transform.y = (check.ty + 0.5) * tileSize;
    }

    mine.unpacked = true;
    mine.seamTileX = check.tx;
    mine.seamTileY = check.ty;
    mine.stripMineId = check.site.id;
    mine.pocketId = check.pocketId;
    mine.resourceType = check.resourceType;
    const by = isOilRig(mine) ? null : byproductOfPocket(check.site, check.pocketId);
    mine.byproductType = by?.material ?? null;
    mine.byproductShare = by?.share ?? 0;
    const stone = isOilRig(mine) ? null : stoneOfPocket(check.site, check.pocketId);
    mine.stoneType = stone?.material ?? null;
    mine.stoneShare = stone?.share ?? 0;
    mine.yieldPerMinute = isOilRig(mine)
        ? getOilSeepYieldPerMinute(check.site)
        : getPocketYieldPerMinute(check.site, check.pocketId);
    mine.exhausted = false;
    mine.powerRequired = 0;
    mine.lastDigTime = now;
    mine.oreAtMs = isOilRig(mine) ? 0 : now + rockMs;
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

/** The second material of a patch (M53): the patch's own, else by its material's rule. */
export function byproductOfPocket(site, pocketId) {
    const pocket = Array.isArray(site?.seamPockets) ? site.seamPockets.find((p) => p?.id === pocketId) : null;
    if (pocket && pocket.byproduct !== undefined) return pocket.byproduct && pocket.byproduct.share > 0 ? pocket.byproduct : null;
    return null;
}

/** The stone of a patch (M53), hauled as concrete; null for limestone or pits made before it. */
export function stoneOfPocket(site, pocketId) {
    const pocket = Array.isArray(site?.seamPockets) ? site.seamPockets.find((p) => p?.id === pocketId) : null;
    return pocket?.stone && pocket.stone.share > 0 ? pocket.stone : null;
}

function addToHeap(mine, harvested, type, share, storedKey, carryKey) {
    if (!type || type === mine.resourceType || !(share > 0) || !(harvested > 0)) return 0;
    const raw = harvested * share + (mine[carryKey] || 0);
    const whole = Math.floor(raw + 1e-9);
    mine[carryKey] = Math.max(0, raw - whole);
    const room = Math.max(0, mine.storeCapacity - mine[storedKey]);
    const added = Math.min(whole, room);
    mine[storedKey] += added;
    return added;
}

/**
 * Some of a second material, and some stone, come up with what is dug, each on
 * a heap of its own no bigger than the store. Returns how much went on the heaps.
 */
export function addByproduct(mine, harvested) {
    if (!mine) return 0;
    return addToHeap(mine, harvested, mine.byproductType, mine.byproductShare, "byproductStored", "byproductCarry")
        + addToHeap(mine, harvested, mine.stoneType, mine.stoneShare, "stoneStored", "stoneCarry");
}

/**
 * Where a mine told to unpack would do so: the tile under its middle, or the
 * nearest valid seam or seep tile that the 2x vehicle also covers. When there is none,
 * the tile and reason that say most about why not.
 */
export function findUnpackTile({ entity, world, stripMines, dieselSeeps, tileSize = DEFAULT_TILE_SIZE }) {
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
        const check = canUnpackMobileMine({ entity, world, stripMines, dieselSeeps, tx, ty, tileSize });
        if (check.valid) return check;
        if (!refused || refused.reason === MOBILE_MINE_REASONS.NOT_A_SEAM || refused.reason === MOBILE_MINE_REASONS.NOT_A_SEEP) refused = check;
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

    /** Find the nearest free seam tile inside the pit that contains `(tx, ty)`, or null if outside all pits. */
    findFreeSeamInCurrentPit(entity, tx, ty) {
        for (const site of this.stripMines || []) {
            if (!site || !Array.isArray(site.seamTiles)) continue;
            const inPit = (Array.isArray(site.pitTiles) && site.pitTiles.some((pt) => pt.x === tx && pt.y === ty))
                || (Array.isArray(site.rampTiles) && site.rampTiles.some((rt) => rt.x === tx && rt.y === ty));
            if (!inPit) continue;
            let best = null;
            let bestDist = Infinity;
            for (const seam of site.seamTiles) {
                if (!seam) continue;
                if (isFiniteStripMineSite(site, seam) && (seam.depleted || seam.amount <= 0)) continue;
                if (isSeamPocketOccupied(this.world, site.id, seam.pocketId, entity.id)) continue;
                const d = Math.hypot(seam.x - tx, seam.y - ty);
                if (d < bestDist) {
                    bestDist = d;
                    best = seam;
                }
            }
            return best;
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
            const sites = { stripMines: this.stripMines, dieselSeeps: this.dieselSeeps };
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
        const sites = { stripMines: this.stripMines, dieselSeeps: this.dieselSeeps };
        const hasExplicitTile = Number.isInteger(target.tx) && Number.isInteger(target.ty);
        const pick = hasExplicitTile
            ? canUnpackMobileMine({ entity, world: this.world, ...sites, tx: target.tx, ty: target.ty, tileSize: this.tileSize })
            : findUnpackTile({ entity, world: this.world, ...sites, tileSize: this.tileSize });

        // If the player clicked Unpack while standing on a pit floor/ramp away from the wall seam, drive onto that pit's free seam
        if (!hasExplicitTile && !pick?.valid && pick?.reason === MOBILE_MINE_REASONS.NOT_A_SEAM && !isOilRig(mine) && movement) {
            const pitSeam = this.findFreeSeamInCurrentPit(entity, pick.tx, pick.ty);
            if (pitSeam) {
                const gx = (pitSeam.x + 0.5) * this.tileSize;
                const gy = (pitSeam.y + 0.5) * this.tileSize;
                movement.setTarget(gx, gy);
                orders.issueCommand("move", { x: gx, y: gy }, false);
                orders.issueCommand("deploy", { deployed: true, tx: pitSeam.x, ty: pitSeam.y }, true);
                return;
            }
        }

        const { tx, ty } = hasExplicitTile ? target : pick;
        unpackMobileMine({
            entity, world: this.world, ...sites, tx, ty, tileSize: this.tileSize, now, onEvent: this.onEvent,
            rockMs: (this.rules?.rockSeconds ?? 0) * 1000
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

        if (now < mine.oreAtMs) {
            mine.lastDigTime = now;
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
                : mineYield(mine, site, this.rules);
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
            addByproduct(mine, harvested);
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
