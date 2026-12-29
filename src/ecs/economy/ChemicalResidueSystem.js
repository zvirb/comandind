/**
 * Chemical Mortar residue and UN flamethrower crystal burning (AB10 / Q87).
 *
 * - GEC Rocket-Assisted Chemical Mortar shells leave a small harvestable,
 *   reactive Cherenkovite residue patch on passable ground that triggers
 *   CrystalHazardSystem toxin damage and heal blocking for unprotected infantry.
 * - UN flamethrowers (`flamethrower` on Crystal Burner, `tank-flamethrower` on
 *   Flame Tank, or any weapon/unit flagged `burnsCrystal`) burn back mortar
 *   residue, wet Cherenkovite seed residue (hooked by AB33), and live crystal
 *   fields, scorching the burned tiles for 90 s so crystal cannot re-nucleate.
 *
 * Pure deterministic ECS logic: no PIXI, DOM, wall-clock timers, or Math.random.
 */

import { TransformComponent, UnitComponent } from "../Component.js";
import { ResourceNodeComponent } from "../ResourceComponents.js";
import { System } from "../System.js";
import { DEFAULT_TILE_SIZE, TERRAIN } from "../../map/TileMap.js";

export const DEFAULT_CHEMICAL_RESIDUE_RULES = Object.freeze({
    mortarWeaponIds: Object.freeze(["chemical-mortar-shell"]),
    mortarResidueAmount: 60,
    mortarTopUpAmount: 40,
    mortarMaxAmount: 200,
    mortarHarvestRate: 25,
    flameWeaponIds: Object.freeze(["flamethrower", "tank-flamethrower"]),
    flameBurnRadiusTiles: 1.2,
    tankFlameBurnRadiusTiles: 1.8,
    flameBurnAmount: 90,
    tankFlameBurnAmount: 180,
    scorchDurationMs: 90000
});

function tileKey(tx, ty) {
    return `${tx},${ty}`;
}

function lookupUnitDef(unitDefs, unitType) {
    if (!unitDefs || !unitType) return null;
    if (unitDefs instanceof Map) return unitDefs.get(unitType) ?? null;
    return unitDefs[unitType] ?? null;
}

/** True if `weapon` leaves reactive Cherenkovite residue on impact. */
export function isChemicalMortarWeapon(weapon, rules = DEFAULT_CHEMICAL_RESIDUE_RULES) {
    if (!weapon) return false;
    if (weapon.leavesCrystalResidue === true) return true;
    return Array.isArray(rules?.mortarWeaponIds) && rules.mortarWeaponIds.includes(weapon.id);
}

/** True if `impact` is from a UN flamethrower or crystal-burning unit/weapon. */
export function isCrystalBurnWeapon(impact, unitDefs = null, rules = DEFAULT_CHEMICAL_RESIDUE_RULES) {
    const weapon = impact?.weapon;
    if (weapon?.burnsCrystal === true) return true;
    if (weapon?.id && Array.isArray(rules?.flameWeaponIds) && rules.flameWeaponIds.includes(weapon.id)) {
        return true;
    }
    const unit = impact?.attacker?.getComponent?.(UnitComponent);
    if (unit) {
        if (unit.burnsCrystal === true) return true;
        const def = lookupUnitDef(unitDefs, unit.unitType);
        if (def?.abilities?.burnsCrystal === true) return true;
    }
    return false;
}

function isTankFlameWeapon(weapon) {
    return weapon?.id === "tank-flamethrower";
}

/**
 * Deterministic ECS system handling chemical mortar Cherenkovite residue
 * patches, wet seed residue tracking (for AB33), and UN flamethrower burning.
 */
export class ChemicalResidueSystem extends System {
    constructor(world, {
        tileMap = null,
        tileSize = DEFAULT_TILE_SIZE,
        unitDefs = null,
        rules = null,
        projectileSystem = null,
        onSpawnResidue = null,
        onDrawCrystal = null,
        onClearCrystal = null,
        onDepletedChange = null
    } = {}) {
        super(world);
        this.requiredComponents = [ResourceNodeComponent, TransformComponent];
        this.priority = 3.56; // right after CrystalHazardSystem (3.55)
        this.tileMap = tileMap;
        this.tileSize = tileSize > 0 ? tileSize : DEFAULT_TILE_SIZE;
        this.unitDefs = unitDefs;
        this.rules = {
            ...DEFAULT_CHEMICAL_RESIDUE_RULES,
            ...(rules && typeof rules === "object" ? rules : {})
        };
        if (rules?.mortarWeaponIds) this.rules.mortarWeaponIds = [...rules.mortarWeaponIds];
        if (rules?.flameWeaponIds) this.rules.flameWeaponIds = [...rules.flameWeaponIds];

        this.onSpawnResidue = typeof onSpawnResidue === "function" ? onSpawnResidue : null;
        this.onDrawCrystal = typeof onDrawCrystal === "function" ? onDrawCrystal : null;
        this.onClearCrystal = typeof onClearCrystal === "function" ? onClearCrystal : null;
        this.onDepletedChange = typeof onDepletedChange === "function" ? onDepletedChange : null;

        this.scorchedUntilMs = new Map();
        this.wetSeedTiles = new Map();
        this._elapsedMs = 0;
        this._projectileSystem = null;
        this._boundHandleImpact = (impact) => this.handleImpact(impact);

        const targetProj = projectileSystem
            ?? world?.systems?.find((s) => typeof s?.addImpactListener === "function")
            ?? null;
        if (targetProj) this.attachProjectileSystem(targetProj);
    }

    get nowMs() {
        return Number.isFinite(this.world?.simTimeMs) ? this.world.simTimeMs : this._elapsedMs;
    }

    attachProjectileSystem(projectileSystem) {
        if (this._projectileSystem === projectileSystem) return;
        this.detachProjectileSystem();
        if (projectileSystem && typeof projectileSystem.addImpactListener === "function") {
            projectileSystem.addImpactListener(this._boundHandleImpact);
            this._projectileSystem = projectileSystem;
        }
    }

    detachProjectileSystem() {
        if (this._projectileSystem && typeof this._projectileSystem.removeImpactListener === "function") {
            this._projectileSystem.removeImpactListener(this._boundHandleImpact);
        }
        this._projectileSystem = null;
    }

    /** True if tile `(tx, ty)` is currently scorched by UN flamethrowers. */
    isTileScorched(tx, ty) {
        const until = this.scorchedUntilMs.get(tileKey(tx, ty));
        return until !== undefined && this.nowMs < until;
    }

    addWetSeed(tx, ty, data = {}) {
        const key = tileKey(tx, ty);
        if (this.isTileScorched(tx, ty)) return false;
        this.wetSeedTiles.set(key, { tx, ty, ...data });
        return true;
    }

    getWetSeed(tx, ty) {
        return this.wetSeedTiles.get(tileKey(tx, ty)) ?? null;
    }

    clearWetSeed(tx, ty) {
        return this.wetSeedTiles.delete(tileKey(tx, ty));
    }

    update(deltaTime) {
        if (!Number.isFinite(deltaTime) || deltaTime <= 0) return;
        this._elapsedMs += Math.round(deltaTime * 1000);

        const now = this.nowMs;
        for (const [key, until] of this.scorchedUntilMs) {
            if (now >= until) this.scorchedUntilMs.delete(key);
        }
    }

    /** Handle a resolved ProjectileSystem impact event. */
    handleImpact(impact) {
        if (!impact || !Number.isFinite(impact.x) || !Number.isFinite(impact.y)) return;

        if (isChemicalMortarWeapon(impact.weapon, this.rules)) {
            this.depositMortarResidue(impact.x, impact.y);
        }
        if (isCrystalBurnWeapon(impact, this.unitDefs, this.rules)) {
            const tank = isTankFlameWeapon(impact.weapon);
            this.burnCrystalArea(
                impact.x,
                impact.y,
                tank ? this.rules.tankFlameBurnRadiusTiles : this.rules.flameBurnRadiusTiles,
                tank ? this.rules.tankFlameBurnAmount : this.rules.flameBurnAmount
            );
        }
    }

    /** True if `(tx, ty)` can receive chemical mortar crystal residue. */
    canDepositAt(tx, ty) {
        if (this.isTileScorched(tx, ty)) return false;
        if (!this.tileMap) return true;
        if (!this.tileMap.inBounds(tx, ty)) return false;
        const terrain = this.tileMap.getTerrain(tx, ty);
        if (terrain === TERRAIN.WATER || terrain === TERRAIN.CLIFF || terrain === TERRAIN.BRIDGE) return false;
        if (this.tileMap.isOccupied?.(tx, ty, "infantry")) return false;
        return true;
    }

    _findCrystalNodeAt(tx, ty) {
        if (!this.world?.getEntitiesWith) return null;
        for (const entity of this.world.getEntitiesWith(ResourceNodeComponent, TransformComponent)) {
            if (!entity?.active || entity.destroyed) continue;
            const node = entity.getComponent(ResourceNodeComponent);
            if (!node || node.resourceType !== "crystal") continue;
            const pos = entity.getComponent(TransformComponent);
            if (!pos) continue;
            if (Math.floor(pos.x / this.tileSize) === tx && Math.floor(pos.y / this.tileSize) === ty) {
                return { entity, node, pos };
            }
        }
        return null;
    }

    /** Leave or reinforce a harvestable Cherenkovite residue patch at `(worldX, worldY)`. */
    depositMortarResidue(worldX, worldY) {
        const tx = Math.floor(worldX / this.tileSize);
        const ty = Math.floor(worldY / this.tileSize);
        if (!this.canDepositAt(tx, ty)) return null;

        const existing = this._findCrystalNodeAt(tx, ty);
        if (existing) {
            if (existing.node.ephemeralResidue && existing.node.maxAmount < this.rules.mortarMaxAmount) {
                existing.node.maxAmount = this.rules.mortarMaxAmount;
            }
            existing.node.addAmount(this.rules.mortarTopUpAmount);
            return existing.entity;
        }

        const amount = this.rules.mortarResidueAmount;
        if (this.onSpawnResidue) {
            return this.onSpawnResidue({ tx, ty, amount, maxAmount: this.rules.mortarMaxAmount }) ?? null;
        }

        const entity = this.world.createEntity();
        entity.addComponent(new TransformComponent((tx + 0.5) * this.tileSize, (ty + 0.5) * this.tileSize));
        const node = new ResourceNodeComponent("crystal", this.rules.mortarMaxAmount, this.rules.mortarHarvestRate, {
            variant: "green",
            rich: false,
            regenerationRate: 0
        });
        node.currentAmount = amount;
        node.ephemeralResidue = true;
        entity.addComponent(node);
        this.world.refreshEntity(entity);
        if (this.onDrawCrystal) this.onDrawCrystal(tx, ty, false);
        return entity;
    }

    /** Burn back live crystal fields, mortar patches and wet seed residue around `(worldX, worldY)`. */
    burnCrystalArea(worldX, worldY, radiusTiles = this.rules.flameBurnRadiusTiles, burnAmount = this.rules.flameBurnAmount) {
        const size = this.tileSize;
        const centerTx = Math.floor(worldX / size);
        const centerTy = Math.floor(worldY / size);
        const span = Math.ceil(Math.max(0, radiusTiles));
        const maxDistSq = (radiusTiles * size) * (radiusTiles * size);
        const scorchUntil = this.nowMs + this.rules.scorchDurationMs;
        const burnedTiles = [];

        for (let dy = -span; dy <= span; dy++) {
            for (let dx = -span; dx <= span; dx++) {
                const tx = centerTx + dx;
                const ty = centerTy + dy;
                const cx = (tx + 0.5) * size;
                const cy = (ty + 0.5) * size;
                if (((cx - worldX) ** 2 + (cy - worldY) ** 2) > maxDistSq + 1e-6) continue;
                const key = tileKey(tx, ty);
                this.wetSeedTiles.delete(key);
                this.scorchedUntilMs.set(key, scorchUntil);
                burnedTiles.push({ tx, ty });

                const existing = this._findCrystalNodeAt(tx, ty);
                if (!existing || existing.node.depleted || existing.node.currentAmount <= 0) continue;
                existing.node.harvest(burnAmount);
                if (existing.node.depleted) {
                    if (existing.node.ephemeralResidue) {
                        existing.entity.active = false;
                        this.onClearCrystal?.(existing.pos);
                    } else {
                        this.onDepletedChange?.(existing.pos, true);
                    }
                }
            }
        }
        return burnedTiles;
    }
}
