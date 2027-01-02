/**
 * Aircraft that fall from the sky (C27, FU03, docs/gameplay/aircraft-crashes.md).
 *
 * An aircraft that dies in the air is gone as a unit at once: nobody can shoot
 * at it, order it or count it. What is left is an entity with only a
 * FallingAircraftComponent, which goes on in the same direction, loses height
 * and hurts what it lands on, whoever that belongs to. The wreck comes with
 * the landing. One that stands on the ground burns where it stands, as before.
 *
 * The landing place is chosen when the fall starts, with the match's own random
 * numbers. Deterministic: no DOM, PIXI, wall-clock timers or Math.random().
 */

import {
    AIComponent, BuildingComponent, CombatComponent, CommandComponent, Component, HealthComponent, MovementComponent, TransformComponent, UnitComponent, VelocityComponent
} from "../Component.js";
import { System } from "../System.js";
import { footprintOfEntity } from "../building/BuildingParts.js";
import { igniteFromGroundFire } from "../combat/BuildingFireSystem.js";
import { damageAgainst } from "../combat/damage.js";
import { startOilFire } from "../combat/OilFireSystem.js";
import { splashShare } from "../combat/splash.js";
import { TargetGrid } from "../combat/TargetGrid.js";
import { distanceToEdge } from "../combat/targeting.js";
import { spawnWreck } from "../combat/UnitDeathSystem.js";
import { checkVolatileCookOff, detonateVolatile } from "../combat/volatility.js";
import { FuelComponent } from "../supply/fuel.js";
import { recordTownAttack } from "../../game/neutralTowns.js";
import { applyExplosionGroundMark, applyFireGroundMark } from "../../map/shelledAndBurntGround.js";
import { TERRAIN } from "../../map/TileMap.js";
import { AIR_STATES, AircraftComponent } from "./AirUnits.js";
import { isLandedInField } from "./fieldLanding.js";
import { isOnAirfield } from "./flightHeight.js";

export const FALL_CAUSES = Object.freeze({ SHOT: "shot-down", NO_FUEL: "out-of-fuel" });

/** What `aircraftCrashes` of rules.json says when a match has no rules, as in tests. */
export const DEFAULT_CRASH_RULES = Object.freeze({
    families: Object.freeze({
        light: Object.freeze({ fallSeconds: [1.6, 3], carry: 0.8, radius: 0.7, damage: 24, fuelDamage: 8, slideTiles: 1.5 }),
        jet: Object.freeze({ fallSeconds: [1.2, 2.4], carry: 1, radius: 1, damage: 48, fuelDamage: 20, slideTiles: 3 }),
        helicopter: Object.freeze({ fallSeconds: [1, 2.2], carry: 0.5, radius: 1.4, damage: 50, fuelDamage: 20, slideTiles: 0 }),
        cargo: Object.freeze({ fallSeconds: [2.4, 4.5], carry: 0.9, radius: 1.5, damage: 70, fuelDamage: 30, slideTiles: 3 }),
        heavy: Object.freeze({ fallSeconds: [3, 6], carry: 0.9, radius: 2.4, damage: 110, fuelDamage: 50, slideTiles: 5 }),
        airship: Object.freeze({ fallSeconds: [5, 6], carry: 0.6, radius: 3.5, damage: 45, fuelDamage: 0, slideTiles: 0 })
    }),
    edgeDamage: 0.25,
    slideShare: 0.5,
    bombShare: 0.35,
    mostOfOwnBombs: 0.9,
    turnDegrees: 12,
    leastTiles: 1.5,
    flightLevels: 8,
    fire: Object.freeze({ seconds: 5, radiusShare: 0.7, damagePerSecond: 6 }),
    townTrustDamage: 20,
    runAsideTiles: 2
});

const ON_GROUND = new Set([AIR_STATES.PARKED, AIR_STATES.REARMING, AIR_STATES.COMPLETE]);
/** Buildings that lie flat: a wreck lies on them. All others take it on the roof. */
const FLAT = /runway|helipad|open-stand|road/;
/** Less fuel than this does not burn. */
const LEAST_FUEL = 0.05;

export class FallingAircraftComponent extends Component {
    /** Plain fields only, so that a save keeps them. Places and lengths are in px, `heading` in radians. */
    constructor(fall = {}) {
        super();
        Object.assign(this, {
            unitType: "air", faction: null, playerId: null, colorIndex: null, shotBy: null, isCivil: false,
            cause: FALL_CAUSES.SHOT, family: "jet", kind: "air",
            x0: 0, y0: 0, x1: 0, y1: 0, heading: 0, startMs: 0, fallMs: 2000, level: 0, groundLevel: 0,
            damage: 0, radius: 0, slide: 0, fuelShare: 0, wreckClass: "light", salvageValue: 1, variant: 0, seed: 0
        }, fall);
    }

    /** How far the fall is, 0 to 1. */
    progress(now) {
        return Math.min(1, Math.max(0, (now - this.startMs) / this.fallMs));
    }

    /** What is left of the height, 1 to 0: slow at first, then faster. */
    height(now) {
        const part = this.progress(now);
        return 1 - part * part;
    }

    placeAt(now) {
        const part = this.progress(now);
        return { x: this.x0 + (this.x1 - this.x0) * part, y: this.y0 + (this.y1 - this.y0) * part };
    }

    shiftPosition({ x, y }) {
        this.x0 += x;
        this.x1 += x;
        this.y0 += y;
        this.y1 += y;
    }
}

const isAircraft = (entity) => entity.hasComponent(AircraftComponent)
    || (entity.hasComponent(UnitComponent) && entity.getComponent(MovementComponent)?.movementClass === "air");

/** Whether an aircraft is in the air, and not on its airfield, pad or carrier. */
export function isAirborne(entity, world) {
    if (!isAircraft(entity)) return false;
    const ac = entity.getComponent(AircraftComponent);
    if (ac) return !ON_GROUND.has(ac.state);
    if (isLandedInField(entity)) return false;
    const flight = entity.getComponent(FuelComponent)?.flight;
    return flight ? !flight.isDown && !isOnAirfield(entity, world) : !isOnAirfield(entity, world);
}

/** What one of its own bombs or rockets does; 0 for planes that carry none. */
export function ownBombs(entity) {
    const weapon = entity.getComponent(CombatComponent)?.weapon;
    if (!weapon?.splash || !weapon.targets?.includes("ground")) return 0;
    return weapon.damage;
}

export class FallingAircraftSystem extends System {
    /**
     * @param {object} [options]
     * @param {object} [options.rules] - `aircraftCrashes` of rules.json
     * @param {Map} [options.unitDefs]
     * @param {Map} [options.buildingDefs]
     * @param {object|null} [options.versus] - what high explosive does to each armour class (warheads.json)
     * @param {(fall: FallingAircraftComponent, entity: Entity) => void} [options.onFall]
     * @param {(crash: object) => void} [options.onCrash]
     */
    constructor(world, { rules = null, unitDefs = null, buildingDefs = null, tileMap = null, tileSize = tileMap?.tileSize ?? 48, versus = null, onFall = null, onCrash = null } = {}) {
        super(world);
        this.priority = 3.59; // after everything that shoots, before UnitDeathSystem buries who died
        Object.assign(this, { rules: { ...DEFAULT_CRASH_RULES, ...rules }, unitDefs, buildingDefs, tileMap, tileSize, versus, onFall, onCrash });
        world.fallingAircraft = this;
    }

    matchesEntity(entity) {
        return entity.hasComponent(TransformComponent)
            && (entity.hasComponent(FallingAircraftComponent) || (entity.hasComponent(HealthComponent) && isAircraft(entity)));
    }

    update() {
        const inOrder = [...this.entities].filter((entity) => !entity.destroyed).sort((a, b) => a.id - b.id);
        const landing = [];
        for (const entity of inOrder) {
            const fall = entity.getComponent(FallingAircraftComponent);
            if (fall) {
                if (entity.active && this.sink(entity, fall)) landing.push([entity, fall]);
            } else if (entity.getComponent(HealthComponent)?.isDead && this.start(entity)) {
                entity.active = false;
            }
        }
        for (const [entity, fall] of landing) this.land(entity, fall);
    }

    // ------------------------------------------------------------ the fall
    /** Whether UnitDeathSystem should leave the wreck of this one to its landing. */
    hasFallen(entity) {
        return entity.getComponent(HealthComponent)?.fellAs != null;
    }

    /**
     * Turn an aircraft in the air into a falling one. The unit itself is gone.
     * @returns {Entity|null} what falls, or null for one on the ground or that fell already
     */
    start(entity, { cause = null, shotBy = undefined, isCivil = false } = {}) {
        const health = entity.getComponent(HealthComponent);
        if (health?.fellAs != null || !isAirborne(entity, this.world)) return null;
        const { rules, tileSize, world } = this;
        const at = entity.getComponent(TransformComponent);
        const unit = entity.getComponent(UnitComponent);
        const ac = entity.getComponent(AircraftComponent);
        const unitType = unit?.unitType ?? ac.aircraftId;
        const def = this.unitDefs?.get?.(unitType) ?? this.unitDefs?.[unitType] ?? null;
        const family = this.familyOf(unit, ac, def);
        const kind = rules.families[family];
        const fuel = entity.getComponent(FuelComponent);
        const fuelShare = fuel ? fuel.level() : 1;

        const { heading, speed } = this.motionOf(entity, at, ac, family);
        const seconds = kind.fallSeconds[0] + (kind.fallSeconds[1] - kind.fallSeconds[0]) * world.rng.next();
        const turned = heading + (world.rng.next() * 2 - 1) * rules.turnDegrees * Math.PI / 180;
        const way = Math.max(rules.leastTiles * tileSize, speed * seconds * kind.carry);
        const [x1, y1] = this.insideMap(at.x + Math.cos(turned) * way, at.y + Math.sin(turned) * way);

        const load = ownBombs(entity);
        const bombs = ac ? (ac.maxAmmo > 0 && !ac.payloadDropped ? ac.ammo / ac.maxAmmo : 0) : 1;
        const fullLoad = load * (def?.aircraft?.maxAmmo ?? ac?.maxAmmo ?? 1);
        let damage = kind.damage + kind.fuelDamage * fuelShare + fullLoad * bombs * rules.bombShare;
        if (fullLoad > 0) damage = Math.min(damage, fullLoad * rules.mostOfOwnBombs - rules.fire.seconds * rules.fire.damagePerSecond);

        const costs = def?.costs ?? {};
        const maxHealth = health?.maxHealth ?? 100;
        const fall = new FallingAircraftComponent({
            unitType, family, seed: entity.id, variant: entity.id % 3,
            faction: unit?.faction ?? ac?.faction ?? null,
            playerId: unit?.playerId ?? unit?.faction ?? ac?.faction ?? null,
            colorIndex: Number.isInteger(unit?.colorIndex) ? unit.colorIndex : null,
            shotBy: shotBy !== undefined ? shotBy : health?.killedBy ?? null,
            isCivil,
            cause: cause ?? (fuel?.flight && fuel.amount <= 0 ? FALL_CAUSES.NO_FUEL : FALL_CAUSES.SHOT),
            kind: unit?.isAirship ? "airship" : family === "heavy" ? "bomber" : "air",
            x0: at.x, y0: at.y, x1, y1,
            heading: Math.atan2(y1 - at.y, x1 - at.x),
            startMs: world.simTimeMs, fallMs: Math.round(seconds * 1000),
            level: Math.max(0, this.levelAt(at.x, at.y)) + rules.flightLevels,
            groundLevel: this.levelAt(x1, y1),
            damage: Math.max(1, Math.round(damage)), radius: kind.radius * tileSize, slide: kind.slideTiles * tileSize, fuelShare,
            wreckClass: maxHealth >= 280 ? "medium" : "light",
            salvageValue: Math.max(1, Math.floor(((Number(costs.steel) || 0) + (Number(costs.copper) || 0)) * 0.25))
        });
        const falling = world.createEntity();
        falling.addComponent(new TransformComponent(at.x, at.y, fall.heading));
        falling.addComponent(fall);
        world.refreshEntity(falling);
        if (health) health.fellAs = falling.id;
        this.warnSoldiers(fall);
        this.onFall?.(fall, falling, entity);
        return falling;
    }

    familyOf(unit, ac, def) {
        const family = def?.factionOverrides?.[unit?.faction]?.aircraft?.crash ?? def?.aircraft?.crash;
        if (unit?.isAirship || (unit?.unitType ?? ac?.aircraftId) === "helium-airship") return "airship";
        if (this.rules.families[family]) return family;
        if (ac?.payloadType === "atomic") return "heavy";
        return ac?.flightMode === "hover" ? "helicopter" : ac?.cargoCapacity > 0 ? "cargo" : "jet";
    }

    /** Where it was flying and how fast, in px a second. One that waited in the air still drifts a little. */
    motionOf(entity, at, ac, family) {
        const velocity = entity.getComponent(VelocityComponent);
        const pace = velocity ? Math.hypot(velocity.vx, velocity.vy) : 0;
        if (pace > 1) return { heading: Math.atan2(velocity.vy, velocity.vx), speed: pace };
        const heading = ac?.heading ?? at.rotation ?? 0;
        if (family === "helicopter" || family === "airship") {
            const isUnderWay = ac && ac.state !== AIR_STATES.HOVERING;
            return { heading, speed: isUnderWay ? ac.speed : 0 };
        }
        return { heading, speed: ac?.speed ?? entity.getComponent(MovementComponent)?.speed ?? 0 };
    }

    insideMap(x, y) {
        const map = this.tileMap;
        if (!map) return [x, y];
        const edge = this.tileSize / 2;
        return [
            Math.min(map.width * this.tileSize - edge, Math.max(edge, x)),
            Math.min(map.height * this.tileSize - edge, Math.max(edge, y))
        ];
    }

    levelAt(x, y) {
        return this.tileMap?.getHeight?.(Math.floor(x / this.tileSize), Math.floor(y / this.tileSize)) || 0;
    }

    /** Move it on. True when it has met the ground, which may be a cliff on the way. */
    sink(entity, fall) {
        const now = this.world.simTimeMs;
        const at = entity.getComponent(TransformComponent);
        at.storePrevious();
        const { x, y } = fall.placeAt(now);
        at.x = x;
        at.y = y;
        if (fall.progress(now) >= 1) return true;
        const level = fall.groundLevel + (fall.level - fall.groundLevel) * fall.height(now);
        return level <= this.levelAt(x, y);
    }

    /** Soldiers below who have nothing to do run aside. Who has orders carries on. */
    warnSoldiers(fall) {
        const { rules, tileSize, world } = this;
        const reach = fall.radius + rules.runAsideTiles * tileSize;
        const [ux, uy] = [Math.cos(fall.heading), Math.sin(fall.heading)];
        const soldiers = [...world.entities].filter((entity) => entity.active && this.isIdleSoldier(entity)).sort((a, b) => a.id - b.id);
        for (const entity of soldiers) {
            const { x, y } = entity.getComponent(TransformComponent);
            const along = Math.min(fall.slide, Math.max(0, (x - fall.x1) * ux + (y - fall.y1) * uy));
            const [dx, dy] = [x - fall.x1 - ux * along, y - fall.y1 - uy * along];
            const away = Math.hypot(dx, dy);
            if (away >= reach) continue;
            // Straight away from it; whoever stands in its line runs to the side
            const side = dx * -uy + dy * ux >= 0 ? 1 : -1;
            const [nx, ny] = away > 1 && along < fall.slide && along > 0 || away > 1 && fall.slide === 0 ? [dx / away, dy / away] : [-uy * side, ux * side];
            const [tx, ty] = this.insideMap(x + nx * (reach - away + tileSize), y + ny * (reach - away + tileSize));
            const tile = [Math.floor(tx / tileSize), Math.floor(ty / tileSize)];
            if (this.tileMap?.isPassable && !this.tileMap.isPassable(...tile, "infantry")) continue;
            entity.getComponent(MovementComponent).setTarget(tx, ty);
        }
    }

    isIdleSoldier(entity) {
        const unit = entity.getComponent(UnitComponent);
        if (!unit || (unit.embarkedInId ?? null) !== null || entity.getComponent(HealthComponent)?.isDead) return false;
        const movement = entity.getComponent(MovementComponent);
        if (movement?.movementClass !== "infantry" || movement.isMoving) return false;
        return !entity.getComponent(CommandComponent)?.currentCommand && !entity.getComponent(CombatComponent)?.target
            && !entity.getComponent(AIComponent)?.patrolLegs;
    }

    // ------------------------------------------------------------ the landing
    land(entity, fall) {
        const { world } = this;
        const at = entity.getComponent(TransformComponent);
        const [x, y] = [at.x, at.y];
        entity.active = false;
        const building = this.buildingAt(x, y);
        const isOnRoof = Boolean(building) && !FLAT.test(building.getComponent(BuildingComponent).buildingType);
        const isOnWater = !building && this.isWater(x, y);
        const path = this.slideFrom(x, y, fall, isOnRoof || isOnWater);
        const hits = this.hurt(path, fall);
        const end = path.at(-1);

        let wreckEntity = null;
        if (!isOnWater) {
            this.markGround(path, fall);
            if (fall.fuelShare > LEAST_FUEL) this.burn(x, y, fall);
            const [wx, wy] = isOnRoof ? this.besideBuilding(building, x, y, fall.heading) : [end.x, end.y];
            if (!this.isWater(wx, wy)) {
                wreckEntity = spawnWreck(world, {
                    x: wx, y: wy, rotation: fall.heading, unitType: fall.unitType, faction: fall.faction, playerId: fall.playerId,
                    wreckClass: fall.wreckClass, variant: fall.variant, salvageValue: fall.salvageValue, isAir: true,
                    isCold: fall.fuelShare <= LEAST_FUEL
                });
            }
        }
        this.blameForTown(hits, fall);
        this.onCrash?.({ fall, x, y, endX: end.x, endY: end.y, hits, wreckEntity, isOnRoof, isOnWater });
    }

    isWater(x, y) {
        return this.tileMap?.getTerrain?.(Math.floor(x / this.tileSize), Math.floor(y / this.tileSize)) === TERRAIN.WATER;
    }

    /** The standing building at a place, the oldest if there are two. */
    buildingAt(x, y) {
        let found = null;
        for (const entity of this.world.entities) {
            if (!entity.active || !entity.hasComponent(BuildingComponent) || entity.getComponent(HealthComponent)?.isDead) continue;
            if (this.covers(entity, x, y) && (!found || entity.id < found.id)) found = entity;
        }
        return found;
    }

    covers(building, x, y) {
        const place = footprintOfEntity(building, this.buildingDefs, this.tileSize);
        const { tileSize } = this;
        return Boolean(place) && x >= place.tx * tileSize && x < (place.tx + place.width) * tileSize
            && y >= place.ty * tileSize && y < (place.ty + place.height) * tileSize;
    }

    /** The places it slides over, a tile apart, with the share of the damage left at each. Walls, water and cliffs stop it. */
    slideFrom(x, y, fall, isStuck) {
        const path = [{ x, y, share: 1 }];
        if (isStuck) return path;
        const { slideShare } = this.rules;
        const steps = Math.floor(fall.slide / this.tileSize);
        const level = this.levelAt(x, y);
        for (let step = 1; step <= steps; step++) {
            const px = x + Math.cos(fall.heading) * step * this.tileSize;
            const py = y + Math.sin(fall.heading) * step * this.tileSize;
            const [ix, iy] = this.insideMap(px, py);
            if (ix !== px || iy !== py || this.isWater(px, py) || this.levelAt(px, py) !== level) break;
            const building = this.buildingAt(px, py);
            path.push({ x: px, y: py, share: slideShare * (1 - (step - 1) / steps) });
            if (building && !FLAT.test(building.getComponent(BuildingComponent).buildingType)) {
                const last = path.pop();
                path.at(-1).wall = { x: last.x, y: last.y, share: last.share };
                break;
            }
        }
        return path;
    }

    /** Every thing on the ground counts once, with the worst place of the slide for it. */
    hurt(path, fall) {
        const grid = new TargetGrid(this.world.entities);
        const shares = new Map();
        const splash = { radius: fall.radius, edgeDamage: this.rules.edgeDamage };
        for (const place of path.flatMap((each) => (each.wall ? [each, each.wall] : [each]))) {
            for (const target of grid.within(place.x, place.y, fall.radius)) {
                if (isAirborne(target.entity, this.world)) continue;
                const share = place.share * splashShare(splash, distanceToEdge(place.x, place.y, target));
                if (share > (shares.get(target.entity) ?? 0)) shares.set(target.entity, share);
            }
        }
        const hits = [];
        const weapon = { damage: fall.damage, versus: this.versus };
        for (const [target, share] of [...shares].sort(([a], [b]) => a.id - b.id)) {
            const health = target.getComponent(HealthComponent);
            if (!target.active || health.isDead || target.getComponent(BuildingComponent)?.buried) continue;
            const amount = this.versus?.[health.armorType] === undefined
                ? Math.max(1, Math.round(fall.damage * share)) : Math.min(fall.damage, damageAgainst(weapon, health.armorType, share));
            const damage = health.takeDamage(amount, "high-explosive") ?? 0;
            this.world.emotionSystem?.recordDamage({ target, damage, maxHealth: health.maxHealth, killed: health.isDead });
            if (health.isDead) {
                target.active = false;
                detonateVolatile(this.world, target, this.tileSize);
            } else {
                checkVolatileCookOff(this.world, target, this.tileSize);
            }
            hits.push({ target, damage, killed: health.isDead });
        }
        return hits;
    }

    /** A crater where it hit, and a furrow along the slide. */
    markGround(path, fall) {
        const { tileMap: map, tileSize, world } = this;
        if (!map?.ground) return;
        const radiusTiles = fall.radius / tileSize;
        applyExplosionGroundMark(map, path[0].x, path[0].y, {
            radiusTiles: Math.max(0.75, radiusTiles * 0.6), centerShelled: Math.min(90, Math.round(18 + fall.damage * 0.3)), edgeDamage: 0.25, tileSize, world
        });
        for (const { x, y, share } of path.slice(1)) {
            applyExplosionGroundMark(map, x, y, { radiusTiles: 0.6, centerShelled: Math.round(20 + 30 * share), edgeDamage: 0.25, tileSize, world });
        }
        if (fall.fuelShare > LEAST_FUEL) {
            applyFireGroundMark(map, path[0].x, path[0].y, { radiusTiles: Math.max(0.9, radiusTiles * 0.7), intensity: 105 + Math.round(60 * fall.fuelShare), tileSize, world });
        }
    }

    burn(x, y, fall) {
        const { fire, edgeDamage } = this.rules;
        const radius = (fall.radius / this.tileSize) * fire.radiusShare;
        startOilFire(this.world, { x, y }, { seconds: fire.seconds * Math.min(1, 0.4 + fall.fuelShare), radius, damagePerSecond: fire.damagePerSecond, edgeDamage });
        igniteFromGroundFire(this.world, x, y, radius, { tileMap: this.tileMap, tileSize: this.tileSize, cause: "aircraft-crash", buildingDefs: this.buildingDefs });
    }

    /** The first open place back along the way it came, so that a wreck does not lie under a house. */
    besideBuilding(building, x, y, heading) {
        for (let step = 1; step <= 24; step++) {
            const px = x - Math.cos(heading) * step * this.tileSize / 2;
            const py = y - Math.sin(heading) * step * this.tileSize / 2;
            const other = this.buildingAt(px, py);
            if (!other && !this.covers(building, px, py)) return this.insideMap(px, py);
        }
        return [x, y];
    }

    /** A warplane on a town costs the one who shot it down a little trust; a civil plane much, and wherever it falls. */
    blameForTown(hits, fall) {
        const match = this.world.match;
        if (!fall.shotBy || !match?.neutralTowns?.length) return;
        const townId = hits.map(({ target }) => target.getComponent(BuildingComponent)?.townId).find((id) => id != null) ?? null;
        if (fall.isCivil) recordTownAttack(match, townId, fall.shotBy, 200);
        else if (townId !== null) recordTownAttack(match, townId, fall.shotBy, this.rules.townTrustDamage);
    }
}

