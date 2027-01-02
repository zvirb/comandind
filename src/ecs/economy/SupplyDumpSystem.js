/**
 * Beachhead supply dump system (EC73):
 * - First landing craft with goods (or an inland supply truck) sets up a 3x3
 *   dump without a builder, spaced >= 20 tiles from other friendly dumps.
 * - Acts as a standalone base with its own stock up to 60 stored goods
 *   (energy excluded). When an HQ/refinery stands within BASE_REACH_TILES,
 *   BaseStockSystem merges the dump into that base and lifts the cap.
 * - Vehicles within 5 tiles refuel (via SupplySystem) and slowly repair using
 *   steel from the dump's own stock. No free emergency trickle.
 * - Engineers build field works (wall, turret, aa-site) within 8 tiles; all
 *   other buildings require an HQ.
 * - When destroyed or scuttled, burns proportionally to stored goods (diesel
 *   most). Enemy engineers can capture it with its stock intact.
 *
 * Pure ECS logic: no DOM, PIXI, wall-clock timers, or Math.random().
 */

import {
    BASE_REACH_TILES,
    STORED_IDS,
    SUPPLY_DUMP_CAPACITY,
    atBase,
    baseOfDepot,
    baseStoredTotal,
    deliverToBase,
    isStandaloneSupplyDumpBase,
    updateBases
} from "../../game/baseStocks.js";
import { spendFactionResources } from "../../game/matchState.js";
import { TERRAIN } from "../../map/TileMap.js";
import {
    BuildingComponent,
    Component,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { System } from "../System.js";
import { SupplySourceComponent } from "../supply/fuel.js";

export const SUPPLY_DUMP_BUILDING_ID = "supply-dump";

export const DEFAULT_SUPPLY_DUMP_RULES = Object.freeze({
    capacity: SUPPLY_DUMP_CAPACITY,
    footprint: 3,
    minSpacingTiles: 20,
    refuelRadiusTiles: 5,
    repairRadiusTiles: 5,
    fieldWorksRadiusTiles: 8,
    fieldWorksAllowed: Object.freeze(["wall", "turret", "aa-site"]),
    repairHpPerSec: 12,
    repairSteelPerHp: 0.04,
    burnDamagePerDiesel: 4.5,
    burnDamagePerOther: 1.2,
    burnRadiusTiles: 4
});

export const DUMP_SETUP_REASONS = Object.freeze({
    OK: "ok",
    TOO_CLOSE: "too_close",
    BAD_GROUND: "bad_ground",
    NO_CARGO: "no_cargo"
});

export function resolveSupplyDumpRules(rules = null) {
    const src = rules?.supplyDump ?? rules ?? {};
    return {
        capacity: Number.isFinite(src.capacity) ? src.capacity : DEFAULT_SUPPLY_DUMP_RULES.capacity,
        footprint: Number.isInteger(src.footprint) ? src.footprint : DEFAULT_SUPPLY_DUMP_RULES.footprint,
        minSpacingTiles: Number.isFinite(src.minSpacingTiles) ? src.minSpacingTiles : DEFAULT_SUPPLY_DUMP_RULES.minSpacingTiles,
        refuelRadiusTiles: Number.isFinite(src.refuelRadiusTiles) ? src.refuelRadiusTiles : DEFAULT_SUPPLY_DUMP_RULES.refuelRadiusTiles,
        repairRadiusTiles: Number.isFinite(src.repairRadiusTiles) ? src.repairRadiusTiles : DEFAULT_SUPPLY_DUMP_RULES.repairRadiusTiles,
        fieldWorksRadiusTiles: Number.isFinite(src.fieldWorksRadiusTiles) ? src.fieldWorksRadiusTiles : DEFAULT_SUPPLY_DUMP_RULES.fieldWorksRadiusTiles,
        fieldWorksAllowed: Array.isArray(src.fieldWorksAllowed)
            ? src.fieldWorksAllowed
            : [...DEFAULT_SUPPLY_DUMP_RULES.fieldWorksAllowed],
        repairHpPerSec: Number.isFinite(src.repairHpPerSec) ? src.repairHpPerSec : DEFAULT_SUPPLY_DUMP_RULES.repairHpPerSec,
        repairSteelPerHp: Number.isFinite(src.repairSteelPerHp) ? src.repairSteelPerHp : DEFAULT_SUPPLY_DUMP_RULES.repairSteelPerHp,
        burnDamagePerDiesel: Number.isFinite(src.burnDamagePerDiesel) ? src.burnDamagePerDiesel : DEFAULT_SUPPLY_DUMP_RULES.burnDamagePerDiesel,
        burnDamagePerOther: Number.isFinite(src.burnDamagePerOther) ? src.burnDamagePerOther : DEFAULT_SUPPLY_DUMP_RULES.burnDamagePerOther,
        burnRadiusTiles: Number.isFinite(src.burnRadiusTiles) ? src.burnRadiusTiles : DEFAULT_SUPPLY_DUMP_RULES.burnRadiusTiles
    };
}

/** Component marking a building entity as a beachhead supply dump (EC73). */
export class SupplyDumpComponent extends Component {
    constructor({
        deployedBy = "landing-craft",
        capacity = SUPPLY_DUMP_CAPACITY,
        burnRatePerMin = 0,
        burned = false
    } = {}) {
        super();
        this.deployedBy = deployedBy;
        this.capacity = capacity;
        this.burnRatePerMin = burnRatePerMin;
        this.burned = burned;
    }

    toJSON() {
        return {
            deployedBy: this.deployedBy,
            capacity: this.capacity,
            burnRatePerMin: this.burnRatePerMin,
            burned: this.burned
        };
    }

    static fromJSON(data = {}) {
        return new SupplyDumpComponent(data);
    }
}

function collectFactionDepots(world, faction) {
    const depots = [];
    for (const entity of world.entities) {
        if (!entity.active) continue;
        const building = entity.getComponent(BuildingComponent);
        const transform = entity.getComponent(TransformComponent);
        if (!building || !transform || building.constructing) continue;
        if ((building.playerId ?? building.faction) !== faction) continue;
        if (building.isDropoff || building.buildingType === "hq" || building.buildingType === "refinery" || building.buildingType === SUPPLY_DUMP_BUILDING_ID) {
            depots.push({ id: entity.id, x: transform.x, y: transform.y, buildingType: building.buildingType });
        }
    }
    return depots;
}

function syncFactionBases(world, match, faction, tileSize, destroyed = new Set()) {
    const depots = collectFactionDepots(world, faction);
    return updateBases(match, faction, depots, BASE_REACH_TILES * tileSize, destroyed);
}

/** Check whether a 3x3 supply dump can be placed at world position `(x, y)`. */
export function canDeploySupplyDump({ world, tileMap = null, faction, x, y, rules = null } = {}) {
    const cfg = resolveSupplyDumpRules(rules);
    const tileSize = tileMap?.tileSize ?? 48;
    const halfFoot = Math.floor(cfg.footprint / 2);

    if (tileMap && typeof tileMap.getTerrain === "function") {
        const cx = Math.floor(x / tileSize);
        const cy = Math.floor(y / tileSize);
        for (let dy = -halfFoot; dy < -halfFoot + cfg.footprint; dy++) {
            for (let dx = -halfFoot; dx < -halfFoot + cfg.footprint; dx++) {
                const tx = cx + dx;
                const ty = cy + dy;
                if (!tileMap.inBounds(tx, ty)) {
                    return { ok: false, reason: DUMP_SETUP_REASONS.BAD_GROUND };
                }
                const terrain = tileMap.getTerrain(tx, ty);
                if (terrain === TERRAIN.WATER || terrain === TERRAIN.CLIFF) {
                    return { ok: false, reason: DUMP_SETUP_REASONS.BAD_GROUND };
                }
            }
        }
    }

    if (world?.entities) {
        const minDistPx = cfg.minSpacingTiles * tileSize;
        for (const entity of world.entities) {
            if (!entity.active) continue;
            const dump = entity.getComponent(SupplyDumpComponent);
            const building = entity.getComponent(BuildingComponent);
            const transform = entity.getComponent(TransformComponent);
            if (!dump || !building || !transform) continue;
            if ((building.playerId ?? building.faction) !== faction) continue;
            if (Math.hypot(transform.x - x, transform.y - y) < minDistPx) {
                return { ok: false, reason: DUMP_SETUP_REASONS.TOO_CLOSE };
            }
        }
    }

    return { ok: true, reason: DUMP_SETUP_REASONS.OK };
}

/** Deploy a beachhead supply dump and deposit its initial cargo up to capacity. */
export function deploySupplyDump({
    world,
    match,
    tileMap = null,
    faction,
    x,
    y,
    cargo = {},
    deployedBy = "landing-craft",
    rules = null,
    tileSize = tileMap?.tileSize ?? 48,
    makeBuilding = null
} = {}) {
    const cfg = resolveSupplyDumpRules(rules);
    const hasCargo = STORED_IDS.some((id) => Number(cargo?.[id]) > 0);
    if (!hasCargo && deployedBy === "landing-craft") {
        return { ok: false, reason: DUMP_SETUP_REASONS.NO_CARGO, entity: null, delivered: {}, overflow: {} };
    }
    const check = canDeploySupplyDump({ world, tileMap, faction, x, y, rules: cfg });
    if (!check.ok) {
        return { ok: false, reason: check.reason, entity: null, delivered: {}, overflow: {} };
    }

    const entity = makeBuilding?.(SUPPLY_DUMP_BUILDING_ID, x, y, faction) ?? world.createEntity();
    if (!entity.hasComponent(BuildingComponent)) {
        entity.addComponent(new TransformComponent(x, y));
        const building = new BuildingComponent(SUPPLY_DUMP_BUILDING_ID, faction, 0, faction);
        building.width = cfg.footprint;
        building.height = cfg.footprint;
        building.isDropoff = true;
        entity.addComponent(building);
        entity.addComponent(new HealthComponent(400, "wood"));
        entity.addComponent(new SupplySourceComponent({
            fromStockpile: true,
            radius: cfg.refuelRadiusTiles,
            fillSeconds: 10,
            faction
        }));
    }
    entity.addComponent(new SupplyDumpComponent({
        deployedBy,
        capacity: cfg.capacity
    }));
    world.refreshEntity?.(entity);

    syncFactionBases(world, match, faction, tileSize);
    const base = baseOfDepot(match, faction, entity.id);
    const { delivered, overflow } = deliverToBase(match, faction, base, cargo, {
        dumpCapacity: cfg.capacity
    });

    return {
        ok: true,
        reason: DUMP_SETUP_REASONS.OK,
        entity,
        base,
        delivered,
        overflow
    };
}

/**
 * Determine whether an engineer may build `buildingType` at tile `(tx, ty)`
 * from a friendly supply dump. Non-field-works require an HQ.
 */
export function canBuildFieldWorkFromDump({
    world,
    faction,
    buildingType,
    tx,
    ty,
    tileSize = 48,
    rules = null
} = {}) {
    const cfg = resolveSupplyDumpRules(rules);
    if (!cfg.fieldWorksAllowed.includes(buildingType)) {
        return { allowed: false, reason: "requires_hq", dump: null };
    }
    const wx = (tx + 0.5) * tileSize;
    const wy = (ty + 0.5) * tileSize;
    const maxDistPx = cfg.fieldWorksRadiusTiles * tileSize;
    for (const entity of world?.entities || []) {
        if (!entity.active) continue;
        const dump = entity.getComponent(SupplyDumpComponent);
        const building = entity.getComponent(BuildingComponent);
        const transform = entity.getComponent(TransformComponent);
        const health = entity.getComponent(HealthComponent);
        if (!dump || !building || !transform || health?.isDead) continue;
        if ((building.playerId ?? building.faction) !== faction) continue;
        if (Math.hypot(transform.x - wx, transform.y - wy) <= maxDistPx) {
            return { allowed: true, reason: "ok", dump: entity };
        }
    }
    return { allowed: false, reason: "out_of_range", dump: null };
}

/** Compute burn explosion damage weighted by stored diesel and other goods. */
export function computeDumpBurnDamage(goods, rules = null) {
    const cfg = resolveSupplyDumpRules(rules);
    if (!goods || typeof goods !== "object") return 0;
    let total = 0;
    for (const id of STORED_IDS) {
        const amount = Math.max(0, Number(goods[id]) || 0);
        if (amount <= 0) continue;
        total += amount * (id === "diesel" ? cfg.burnDamagePerDiesel : cfg.burnDamagePerOther);
    }
    return total;
}

/**
 * Capture a supply dump for `newFaction`, transferring its standalone stock
 * when it is not merged into an HQ/refinery base.
 */
export function captureSupplyDump({ world, match, dumpEntity, newFaction, tileSize = 48 } = {}) {
    if (!world || !match || !dumpEntity?.active || !newFaction) {
        return { ok: false, transferred: {} };
    }
    const building = dumpEntity.getComponent(BuildingComponent);
    const dump = dumpEntity.getComponent(SupplyDumpComponent);
    if (!building || !dump) return { ok: false, transferred: {} };

    const oldFaction = building.playerId ?? building.faction;
    if (oldFaction === newFaction) return { ok: true, transferred: {} };

    const oldBase = baseOfDepot(match, oldFaction, dumpEntity.id);
    const transferred = {};
    if (oldBase && isStandaloneSupplyDumpBase(oldBase)) {
        for (const id of STORED_IDS) {
            const amount = oldBase.goods[id] || 0;
            if (amount > 0) {
                transferred[id] = amount;
                oldBase.goods[id] = 0;
                match.resources[oldFaction][id] = Math.max(0, (match.resources[oldFaction][id] || 0) - amount);
            }
        }
    }

    building.faction = newFaction;
    building.playerId = newFaction;
    const supply = dumpEntity.getComponent(SupplySourceComponent);
    if (supply) supply.faction = newFaction;

    syncFactionBases(world, match, oldFaction, tileSize);
    syncFactionBases(world, match, newFaction, tileSize);

    const newBase = baseOfDepot(match, newFaction, dumpEntity.id);
    if (newBase && Object.keys(transferred).length > 0) {
        deliverToBase(match, newFaction, newBase, transferred, { dumpCapacity: dump.capacity });
    }

    return { ok: true, transferred };
}

/** Apply dump burn damage to all active units/buildings within `radiusTiles`. */
function applyBurnBlast(world, originX, originY, damage, radiusTiles, tileSize) {
    if (damage <= 0) return [];
    const radiusPx = radiusTiles * tileSize;
    const hit = [];
    for (const entity of world.entities) {
        if (!entity.active) continue;
        const transform = entity.getComponent(TransformComponent);
        const health = entity.getComponent(HealthComponent);
        if (!transform || !health || health.isDead) continue;
        const dist = Math.hypot(transform.x - originX, transform.y - originY);
        if (dist > radiusPx) continue;
        const falloff = Math.max(0.25, 1 - dist / Math.max(1, radiusPx));
        const dealt = damage * falloff;
        health.takeDamage(dealt);
        hit.push({ entityId: entity.id, damage: dealt });
    }
    return hit;
}

/** Owner scuttles a supply dump, burning its stock and damaging nearby units. */
export function scuttleSupplyDump({ world, match, dumpEntity, tileSize = 48, rules = null } = {}) {
    const cfg = resolveSupplyDumpRules(rules);
    if (!world || !match || !dumpEntity?.active) {
        return { ok: false, burnDamage: 0, radius: cfg.burnRadiusTiles, hit: [] };
    }
    const building = dumpEntity.getComponent(BuildingComponent);
    const dump = dumpEntity.getComponent(SupplyDumpComponent);
    const transform = dumpEntity.getComponent(TransformComponent);
    const health = dumpEntity.getComponent(HealthComponent);
    if (!building || !dump || !transform) {
        return { ok: false, burnDamage: 0, radius: cfg.burnRadiusTiles, hit: [] };
    }
    const faction = building.playerId ?? building.faction;
    const base = baseOfDepot(match, faction, dumpEntity.id);
    const goodsSnapshot = base && isStandaloneSupplyDumpBase(base) ? { ...base.goods } : {};
    const burnDamage = dump.burned ? 0 : computeDumpBurnDamage(goodsSnapshot, cfg);
    dump.burned = true;

    if (health) health.takeDamage(health.currentHealth + 1);
    dumpEntity.active = false;
    syncFactionBases(world, match, faction, tileSize, new Set([dumpEntity.id]));

    const hit = applyBurnBlast(world, transform.x, transform.y, burnDamage, cfg.burnRadiusTiles, tileSize);
    return { ok: true, burnDamage, radius: cfg.burnRadiusTiles, hit };
}

/** Withdraw stored goods from a dump's base stock to reload a craft or truck. */
export function withdrawFromSupplyDump({ match, faction, dumpEntity, request = {} } = {}) {
    const withdrawn = {};
    if (!match || !dumpEntity) return withdrawn;
    const base = baseOfDepot(match, faction, dumpEntity.id);
    if (!base) return withdrawn;
    atBase(match, faction, base, (stock) => {
        for (const id of STORED_IDS) {
            const want = Math.max(0, Number(request[id]) || 0);
            if (want <= 0) continue;
            const have = Math.max(0, stock.resources[faction]?.[id] || 0);
            const take = Math.min(want, have);
            if (take > 0 && spendFactionResources(stock, faction, { [id]: take })) {
                withdrawn[id] = take;
            }
        }
    });
    return withdrawn;
}

/** Estimate how many minutes a dump's diesel will last at `burnRatePerMin`. */
export function estimateDumpDieselMinutes(match, faction, dumpEntity, burnRatePerMin = null) {
    if (!match || !dumpEntity) return 0;
    const dump = dumpEntity.getComponent(SupplyDumpComponent);
    const rate = burnRatePerMin !== null ? burnRatePerMin : (dump?.burnRatePerMin ?? 0);
    const base = baseOfDepot(match, faction, dumpEntity.id);
    const diesel = Math.max(0, base?.goods?.diesel ?? 0);
    if (diesel <= 0) return 0;
    if (!Number.isFinite(rate) || rate <= 0) return Infinity;
    return diesel / rate;
}

/**
 * ECS system managing supply-dump vehicle repair (using dump steel only),
 * destruction burn blasts, and diesel burn-rate tracking.
 */
export class SupplyDumpSystem extends System {
    constructor(world, { match = null, rules = null, tileSize = 48, leavesRuins = false } = {}) {
        super(world);
        this.requiredComponents = [SupplyDumpComponent, BuildingComponent, TransformComponent];
        this.priority = 3.6;
        this.match = match;
        this.rules = resolveSupplyDumpRules(rules);
        this.tileSize = tileSize;
        this.leavesRuins = leavesRuins; // others take a destroyed building off the map, with its fire and rubble
        this._lastDiesel = new Map();
        this._repairSteelCarry = new Map();
    }

    update(deltaTime) {
        if (!this.match || deltaTime <= 0) return;
        const cfg = this.rules;
        const repairRadiusPx = cfg.repairRadiusTiles * this.tileSize;

        for (const entity of [...this.entities]) {
            const dump = entity.getComponent(SupplyDumpComponent);
            const building = entity.getComponent(BuildingComponent);
            const transform = entity.getComponent(TransformComponent);
            const health = entity.getComponent(HealthComponent);
            if (!dump || !building || !transform) continue;
            const faction = building.playerId ?? building.faction;
            const base = baseOfDepot(this.match, faction, entity.id);

            // Destruction burn blast (once per dump)
            if (health?.isDead) {
                if (!dump.burned) {
                    dump.burned = true;
                    const goods = base && isStandaloneSupplyDumpBase(base) ? { ...base.goods } : {};
                    const burnDamage = computeDumpBurnDamage(goods, cfg);
                    applyBurnBlast(this.world, transform.x, transform.y, burnDamage, cfg.burnRadiusTiles, this.tileSize);
                    if (this.leavesRuins) continue;
                    entity.active = false;
                    syncFactionBases(this.world, this.match, faction, this.tileSize, new Set([entity.id]));
                }
                continue;
            }

            if (!entity.active || !base) continue;

            // Track diesel burn rate per minute using an exponential moving average.
            const dieselNow = Math.max(0, base.goods?.diesel ?? 0);
            const prevDiesel = this._lastDiesel.has(entity.id) ? this._lastDiesel.get(entity.id) : dieselNow;
            this._lastDiesel.set(entity.id, dieselNow);
            if (dieselNow < prevDiesel) {
                const instRate = ((prevDiesel - dieselNow) / deltaTime) * 60;
                dump.burnRatePerMin = dump.burnRatePerMin > 0
                    ? dump.burnRatePerMin * 0.7 + instRate * 0.3
                    : instRate;
            }

            // Slow repair of friendly damaged units within repair radius, paying steel from THIS base only.
            const maxHeal = cfg.repairHpPerSec * deltaTime;
            for (const other of this.world.entities) {
                if (!other.active || other.id === entity.id) continue;
                const unit = other.getComponent(UnitComponent);
                const otherTransform = other.getComponent(TransformComponent);
                const otherHealth = other.getComponent(HealthComponent);
                if (!unit || !otherTransform || !otherHealth || otherHealth.isDead) continue;
                if ((unit.playerId ?? unit.faction) !== faction) continue;
                // Who is sick from the crystal can't be mended past that, and steel does a soldier no good
                const missing = otherHealth.getEffectiveMaxHealth() - otherHealth.currentHealth;
                if (other.getComponent(MovementComponent)?.movementClass === "infantry") continue;
                if (missing <= 0) continue;
                if (Math.hypot(otherTransform.x - transform.x, otherTransform.y - transform.y) > repairRadiusPx) continue;

                const heal = Math.min(missing, maxHeal);
                const steelCost = heal * cfg.repairSteelPerHp;
                let carry = this._repairSteelCarry.get(entity.id) || 0;
                let canPay = true;
                while (carry < steelCost - 1e-9) {
                    const bought = atBase(this.match, faction, base, (stock) => (
                        spendFactionResources(stock, faction, { steel: 1 })
                    ));
                    if (!bought) {
                        canPay = false;
                        break;
                    }
                    carry += 1;
                }
                if (canPay) {
                    this._repairSteelCarry.set(entity.id, Math.max(0, carry - steelCost));
                    otherHealth.heal(heal);
                } else {
                    this._repairSteelCarry.set(entity.id, carry);
                }
            }
        }
    }

    /** Convenience helper returning total stored goods across a dump's base. */
    getStoredTotal(dumpEntity) {
        if (!this.match || !dumpEntity) return 0;
        const building = dumpEntity.getComponent(BuildingComponent);
        if (!building) return 0;
        const base = baseOfDepot(this.match, building.playerId ?? building.faction, dumpEntity.id);
        return baseStoredTotal(base);
    }
}
