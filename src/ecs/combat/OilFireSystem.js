/**
 * Burning oil (EC51): the fire a destroyed oil rig leaves on its seep. For some
 * seconds it hurts everything close by, of every side, less towards the edge.
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { getClimateFireSpreadMultiplier } from "../../map/wetlandRegion.js";
import { Component, HealthComponent, TransformComponent, UnitComponent } from "../Component.js";
import { System } from "../System.js";
import { TargetGrid } from "./TargetGrid.js";
import { splashShare } from "./splash.js";
import { distanceToEdge, hitOn } from "./targeting.js";
import { detonateVolatile } from "./volatility.js";
import { applyFireGroundMark } from "../../map/shelledAndBurntGround.js";

const DEFAULT_OIL_FIRE = Object.freeze({ seconds: 10, radius: 2.5, damagePerSecond: 25, edgeDamage: 0.25 });
/** How often the fire hurts, in ms. */
const BURN_EVERY_MS = 500;

export class OilFireComponent extends Component {
    /**
     * @param {object} [options] - `mining.rigFire` of rules.json
     * @param {number} [options.radius] - tiles
     * @param {number} [options.edgeDamage] - share of the damage left at the edge
     * @param {number} [options.startMs] - simulation time it began
     */
    constructor({ seconds, radius, damagePerSecond, edgeDamage, startMs = 0 } = DEFAULT_OIL_FIRE) {
        super();
        this.radius = radius;
        this.damagePerSecond = damagePerSecond;
        this.edgeDamage = edgeDamage;
        this.endMs = startMs + seconds * 1000;
        this.nextBurnMs = startMs + BURN_EVERY_MS;
    }
}

/** Set the ground at `x`, `y` on fire. */
export function startOilFire(world, { x, y }, rules = {}) {
    const fire = world.createEntity();
    fire.addComponent(new TransformComponent(x, y));
    fire.addComponent(new OilFireComponent({ ...DEFAULT_OIL_FIRE, ...rules, startMs: world.simTimeMs }));
    return world.refreshEntity(fire);
}

export class OilFireSystem extends System {
    /** @param {object|null} [options.versus] - what fire does to each armour class (warheads.json) */
    constructor(world, { tileSize = DEFAULT_TILE_SIZE, versus = null, biome = null } = {}) {
        super(world);
        this.requiredComponents = [OilFireComponent, TransformComponent];
        this.priority = 3.55; // after the shots, before UnitDeathSystem buries who died
        this.tileSize = tileSize;
        this.versus = versus;
        this.biome = biome;
    }

    update() {
        const now = this.world.simTimeMs;
        const burning = [...this.entities].filter((entity) => entity.active).sort((a, b) => a.id - b.id);
        let grid = null;
        for (const entity of burning) {
            const fire = entity.getComponent(OilFireComponent);
            if (now >= fire.nextBurnMs) {
                fire.nextBurnMs += BURN_EVERY_MS;
                grid ??= new TargetGrid(this.world.entities);
                this.burn(entity, fire, grid);
            }
            if (now >= fire.endMs) entity.active = false;
        }
    }

    burn(entity, { radius, edgeDamage, damagePerSecond }, grid) {
        const { x, y } = entity.getComponent(TransformComponent);
        const fireMult = getClimateFireSpreadMultiplier(this.biome ?? this.world?.tileMap?.biome);
        const area = { radius: radius * this.tileSize * (fireMult < 1 ? Math.max(0.5, fireMult) : 1), edgeDamage };
        if (this.world?.tileMap?.ground) {
            applyFireGroundMark(this.world.tileMap, x, y, {
                radiusTiles: radius,
                intensity: 48,
                tileSize: this.tileSize,
                world: this.world
            });
        }
        const damage = damagePerSecond * (BURN_EVERY_MS / 1000) * fireMult;
        const flames = {
            damage,
            weapon: this.versus && { damage, versus: this.versus },
            canAttackGround: true,
            canAttackAir: false
        };
        for (const near of grid.within(x, y, area.radius)) {
            const target = near.entity;
            const loss = hitOn(flames, target, splashShare(area, distanceToEdge(x, y, near)));
            if (loss <= 0) continue;
            const health = target.getComponent(HealthComponent);
            const dealt = health.takeDamage(loss, "fire") ?? 0;
            this.world.emotionSystem?.recordDamage({ target, damage: dealt, maxHealth: health.maxHealth, killed: health.isDead });
            if (!health.isDead) continue;
            if (target.hasComponent(UnitComponent)) target.active = false;
            detonateVolatile(this.world, target, this.tileSize);
        }
    }
}
