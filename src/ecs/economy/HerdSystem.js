/**
 * Herds in a running match: every animal is a creature of its own that walks,
 * grazes, breeds and can be hunted.
 *
 * Wild animals keep together and run from soldiers and vehicles. A working farm
 * feeds animals: those that come near stay with it, up to the room its tier
 * has, and breed at the pace of its tier (FARM_TIERS). From tier 2 on part of
 * its fields is a fenced pasture, and the animals live inside the fence.
 *
 * Meat goes to a base: from the hunt to the nearest one of the hunter's side,
 * and from a farm that has no more room whenever another animal is born.
 */

import { AnimalComponent, FarmComponent } from "../ResourceComponents.js";
import { BuildingComponent, CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../Component.js";
import { isRunningSilentBattery } from "../supply/crystalBattery.js";
import { System } from "../System.js";
import { deliverAt } from "../../game/baseStocks.js";
import {
    FEED_REACH_TILES, GROW_SECONDS, HARVEST_SECONDS, SPECIES, WILD_BIRTH_SECONDS, WILD_ROOM, assignWildHerds, YOUNG_SIZE, foodOf, grownShare
} from "../../game/livestock.js";
import { FARM_TIERS, getSmogTier } from "../../game/resources.js";
import { TERRAIN } from "../../map/TileMap.js";
import { builtTiles } from "./builtTiles.js";
import { getWorldEntityPools } from "../worldPools.js";
import { Fences, canStep, findWalk, isClearLine, isWalkable } from "./animalWalk.js";
import { registerWildHerds, stepWildHerdRespawn } from "./herdRespawn.js";
import { findNearestDoor } from "../../game/townWays.js";

/** Ground that wheat and pasture grow on. */
const FIELD_TERRAIN = new Set([TERRAIN.GROUND, TERRAIN.EARTH]);
/** Seconds an animal grazes before it walks on, from and to. */
const GRAZE_SECONDS = [2, 9];
/** How far wild animals stray from the middle of their herd. */
const WILD_ROAM_TILES = 3;
/** Wild animals run when a unit comes this near, which is inside the 3 tiles a rifle reaches, and this far. */
const FLEE_TILES = 2.5;
const FLEE_RUN_TILES = 6;
/** The ways to run, best first: straight away from the danger, then ever more to a side. */
const FLEE_TURNS = [[1, 0], [0.71, 0.71], [0.71, -0.71], [0, 1], [0, -1]];
/** Steps between looks for danger, and seconds between animals that come to a farm. */
const LOOK_STEPS = 5;
const ARRIVE_SECONDS = 4;
/** A hunter goes on to another animal of the herd this near. */
const NEXT_QUARRY_TILES = 20;

const byId = (a, b) => a.id - b.id;
const placeOf = (entity) => entity.getComponent(TransformComponent);
const animalOf = (entity) => entity.getComponent(AnimalComponent);
const isGrown = (entity) => grownShare(animalOf(entity).age) >= 1;

function chance(seed, roll) {
    let h = Math.imul(seed ^ 0x9e3779b9, 374761393) + Math.imul(roll, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** The side whose farm feeds this animal, or null for a wild one. */
export function animalOwner(world, entity) {
    const { farmId } = animalOf(entity);
    if (farmId === null) return null;
    const b = world.getEntityById(farmId)?.getComponent(BuildingComponent);
    return b?.playerId ?? b?.faction ?? null;
}

/** Whether units of a side may be sent to shoot this: any animal that is not on a farm of theirs. */
export function canHunt(world, faction, entity) {
    return Boolean(entity?.active && entity.hasComponent(AnimalComponent)) && animalOwner(world, entity) !== faction;
}

/** Who can be sent hunting: units with a gun. */
export function isHunter(entity) {
    return entity.hasComponent(UnitComponent) && entity.hasComponent(CombatComponent);
}

export class HerdSystem extends System {
    constructor(world, { match, tileMap, entityFactory, selfDeliver = true }) {
        super(world);
        this.priority = 2.7; // after the buildings, before anyone shoots
        Object.assign(this, { match, tileMap, entityFactory });
        this.selfDeliver = selfDeliver !== false;
        this.fences = new Fences();
        this.farms = new Map(); // farm id -> { entity, building, farm, working, wheat, pen }
        this._layFieldsSig = null;
    }

    matchesEntity(entity) {
        return entity.hasComponent(TransformComponent) && (entity.hasComponent(AnimalComponent) || entity.hasComponent(FarmComponent));
    }

    safeAnimalSpot(px, py) {
        const { tileSize } = this.tileMap;
        const tx = Math.floor(px / tileSize);
        const ty = Math.floor(py / tileSize);
        if (isWalkable(this.tileMap, tx, ty)) return { x: px, y: py };
        const door = findNearestDoor(this.tileMap, px / tileSize, py / tileSize, null, this.match?.neutralTowns, { kind: "animal" });
        return door ? { x: door.x * tileSize, y: door.y * tileSize } : { x: px, y: py };
    }

    /** Put the map's wild herds into a new match. */
    populate(herds, biome) {
        const assigned = assignWildHerds(herds, biome);
        const { tileSize } = this.tileMap;
        registerWildHerds(this.match, assigned, biome, tileSize);
        assigned.forEach((herd, h) => {
            const { species } = herd;
            const rawHome = { x: (herd.x + herd.width / 2) * tileSize, y: (herd.y + herd.height / 2) * tileSize };
            const home = this.safeAnimalSpot(rawHome.x, rawHome.y);
            for (let i = 0; i < herd.animalCount; i++) {
                const seed = (h + 1) * 1000 + i;
                const spot = this.safeAnimalSpot(
                    (herd.x + (0.2 + 0.6 * chance(seed, -1)) * herd.width) * tileSize,
                    (herd.y + (0.2 + 0.6 * chance(seed, -2)) * herd.height) * tileSize
                );
                this.entityFactory.createAnimal(
                    species,
                    spot.x,
                    spot.y,
                    { herd: herd.id, home, age: GROW_SECONDS, seed }
                );
            }
        });
    }

    /** The animals that a farm feeds, or the wild ones with null, oldest first. */
    animalsOf(farmId) {
        return [...this.entities]
            .filter((entity) => entity.active && animalOf(entity)?.farmId === farmId)
            .sort(byId);
    }

    /** The nearest animal that a side can hunt, or null. */
    nearestQuarry(faction, x, y, reach = Infinity, fits = () => true) {
        let best = null;
        let bestDistance = reach;
        for (const entity of [...this.entities].sort(byId)) {
            if (!canHunt(this.world, faction, entity) || !fits(animalOf(entity))) continue;
            const at = placeOf(entity);
            const distance = Math.hypot(at.x - x, at.y - y);
            if (distance < bestDistance) [best, bestDistance] = [entity, distance];
        }
        return best;
    }

    update(dt) {
        super.update(dt);
        this.layFields();
        const { farmMultiplier } = getSmogTier(this.match.pollution || 0);
        for (const [id, { entity, working, farm }] of this.farms) {
            if (!working) continue;
            this.growWheat(entity, farm, dt);
            if (this.isTime(ARRIVE_SECONDS, id)) this.takeIn(entity, farm);
            this.breedOnFarm(entity, farm, dt * farmMultiplier);
        }
        this.breedInTheWild(dt);
        stepWildHerdRespawn(this, dt);
        const animals = [];
        for (const entity of this.entities) {
            if (entity.active && entity.hasComponent(AnimalComponent)) animals.push(entity);
        }
        animals.sort(byId);
        let danger = null;
        const getDangers = () => {
            if (danger === null) danger = this.dangers();
            return danger;
        };
        for (let i = 0; i < animals.length; i++) {
            this.live(animals[i], getDangers, dt);
        }
    }

    isTime(seconds, offset) {
        return (this.world.tick + offset) % Math.round(seconds * 15) === 0;
    }

    // ---- fields and fences --------------------------------------------------

    /** Which tiles round each farm are wheat and which are its pen. Farms that stand close share the ground, the oldest first. */
    layFields(force = false) {
        const farms = [];
        for (const entity of this.entities) {
            if (entity.active && entity.hasComponent(FarmComponent)) farms.push(entity);
        }
        farms.sort(byId);
        let sig = `${this.world?._entityVersion ?? 0}|${this.tileMap?._terrainVersion ?? 0}|${farms.length}`;
        for (let i = 0; i < farms.length; i++) {
            const e = farms[i];
            const b = e.getComponent(BuildingComponent);
            const f = e.getComponent(FarmComponent);
            sig += `|${e.id}:${b?.constructing ? 1 : 0}:${f.state.tier}:${f.state.tileX},${f.state.tileY}`;
        }
        const pools = getWorldEntityPools(this.world);
        if (pools) {
            let unpacked = 0;
            for (let i = 0; i < pools.zoneOwners.length; i++) {
                const z = pools.zoneOwners[i];
                if (z.active && z.getComponent("MobileMineComponent")?.unpacked) unpacked++;
            }
            sig += `|m:${unpacked}`;
        }
        if (!force && sig === this._layFieldsSig) {
            for (const laid of this.farms.values()) {
                laid.working = laid.building.powered !== false;
            }
            return;
        }
        this._layFieldsSig = sig;
        this.farms = new Map();
        const pens = [];
        // Nothing is sown on tracks, pipes, unpacked mines or crystals either
        const taken = farms.length > 0 ? builtTiles(this.world, this.tileMap, { crystals: true }) : new Set();
        for (const entity of farms) {
            const building = entity.getComponent(BuildingComponent);
            if (!building || building.constructing) continue;
            const farm = entity.getComponent(FarmComponent);
            const { tier, tileX, tileY } = farm.state;
            const level = this.tileMap.getElevation(tileX, tileY);
            const free = farm.fields.filter(({ x, y }) => isWalkable(this.tileMap, x, y)
                && FIELD_TERRAIN.has(this.tileMap.getTerrain(x, y)) && this.tileMap.getElevation(x, y) === level
                && !taken.has(this.tileMap.index(x, y)));
            const tiles = (list) => list.map(({ x, y }) => this.tileMap.index(x, y));
            const wheat = tiles(free.filter(({ fieldType }) => fieldType === "grain-field"));
            const pen = tier > 1 ? this.largestPart(tiles(free.filter(({ fieldType }) => fieldType !== "grain-field"))) : [];
            for (const tile of [...wheat, ...pen]) taken.add(tile);
            const laid = { entity, building, farm, working: building.powered !== false, wheat, pen: null };
            if (pen.length > 0) pens.push(laid.pen = { tiles: pen, gate: null });
            this.farms.set(entity.id, laid);
        }
        this.fences = new Fences(pens);
        for (const pen of pens) pen.gate = this.gateOf(pen);
    }

    neighbours(tile) {
        const { width } = this.tileMap;
        const x = tile % width;
        const y = Math.floor(tile / width);
        return [[0, 1], [1, 0], [0, -1], [-1, 0]].map(([dx, dy]) => [x + dx, y + dy])
            .filter(([nx, ny]) => this.tileMap.inBounds(nx, ny)).map(([nx, ny]) => this.tileMap.index(nx, ny));
    }

    /** One fence goes round one piece of ground, without tiles that stick out on their own. */
    largestPart(all) {
        const known = new Set(all);
        const tiles = all.filter((tile) => this.neighbours(tile).filter((next) => known.has(next)).length > 1);
        const left = new Set(tiles);
        let largest = [];
        for (const tile of tiles) {
            if (!left.delete(tile)) continue;
            const part = [tile];
            for (let i = 0; i < part.length; i++) {
                for (const next of this.neighbours(part[i])) if (left.delete(next)) part.push(next);
            }
            if (part.length > largest.length) largest = part;
        }
        return largest;
    }

    /** The southernmost side of the pen that can be reached from outside. */
    gateOf({ tiles }) {
        const { width } = this.tileMap;
        for (const inside of [...tiles].sort((a, b) => b - a)) {
            for (const outside of this.neighbours(inside)) {
                if (this.fences.penOf.has(outside)) continue;
                const [ax, ay, bx, by] = [inside % width, Math.floor(inside / width), outside % width, Math.floor(outside / width)];
                if (isWalkable(this.tileMap, bx, by) && !this.tileMap.isCliffEdge(ax, ay, bx, by)) return { inside, outside };
            }
        }
        return null;
    }

    // ---- food and young -----------------------------------------------------

    /** The fields give their harvest at once when selfDeliver is true, or stay ripe until a food-harvester reaps them. */
    growWheat(entity, farm, dt) {
        farm.ripe += dt / HARVEST_SECONDS;
        if (farm.ripe < 1) return;
        if (!this.selfDeliver) {
            farm.ripe = 1;
            return;
        }
        farm.ripe = 0;
        const { x, y } = placeOf(entity);
        const owner = entity.getComponent(BuildingComponent);
        deliverAt(this.match, owner.playerId ?? owner.faction, x, y, "food", farm.harvestFood(this.match.pollution || 0));
    }

    /** One hungry animal nearby comes to a farm that has room. */
    takeIn(entity, farm) {
        const { room } = FARM_TIERS[farm.tier].herd;
        if (this.animalsOf(entity.id).length >= room) return;
        const farmAt = placeOf(entity);
        const distance = (animal) => Math.hypot(placeOf(animal).x - farmAt.x, placeOf(animal).y - farmAt.y);
        const near = this.animalsOf(null)
            .filter((animal) => distance(animal) <= FEED_REACH_TILES * this.tileMap.tileSize)
            .sort((a, b) => distance(a) - distance(b) || a.id - b.id);
        for (const entityNear of near) {
            const animal = animalOf(entityNear);
            const path = this.walkTo(entityNear, this.placeOnFarm(entity.id, animal));
            if (!path) continue;
            Object.assign(animal, { farmId: entity.id, path, fleeing: false, sinceBirth: 0 });
            return;
        }
    }

    /** `seconds` go slower under smog. */
    breedOnFarm(entity, farm, seconds) {
        const herd = this.animalsOf(entity.id);
        const { room, birthSeconds } = FARM_TIERS[farm.tier].herd;
        if (herd.length === 0) return;
        if (!this.selfDeliver && herd.length >= room) {
            farm.sinceBirth = 0;
            return;
        }
        const mother = this.pickMother(herd, animalOf(herd[0]));
        if (!mother) {
            farm.sinceBirth = 0;
            return;
        }
        farm.sinceBirth += seconds;
        if (farm.sinceBirth < birthSeconds) return;
        farm.sinceBirth = 0;
        if (herd.length >= room) this.slaughter(entity, herd);
        this.bear(mother);
    }

    /** No more room: the oldest animal of the kind there is most of feeds the base. */
    slaughter(farmEntity, herd) {
        const count = (species) => herd.filter((entity) => animalOf(entity).species === species).length;
        const oldest = [...herd].sort((a, b) => count(animalOf(b).species) - count(animalOf(a).species)
            || animalOf(b).age - animalOf(a).age || a.id - b.id)[0];
        const { species, age } = animalOf(oldest);
        const { x, y } = placeOf(farmEntity);
        const farmOwner = farmEntity.getComponent(BuildingComponent);
        deliverAt(this.match, farmOwner.playerId ?? farmOwner.faction, x, y, "food", foodOf(species, age));
        oldest.active = false; // the World removes it at the end of this step
    }

    breedInTheWild(dt) {
        const herds = new Map();
        for (const entity of this.animalsOf(null)) {
            const { herd } = animalOf(entity);
            if (!herds.has(herd)) herds.set(herd, []);
            herds.get(herd).push(entity);
        }
        this.leaders = new Map([...herds].map(([herd, animals]) => [herd, animals[0]]));
        for (const animals of herds.values()) {
            const leader = animalOf(animals[0]);
            const mother = animals.length < WILD_ROOM && this.pickMother(animals, leader);
            if (!mother) continue;
            leader.sinceBirth += dt;
            if (leader.sinceBirth < WILD_BIRTH_SECONDS) continue;
            leader.sinceBirth = 0;
            this.bear(mother);
        }
    }

    /** A grown animal that has a grown one of its kind beside it, or null: a lone animal has no young. */
    pickMother(herd, { seed, rolls }) {
        const grown = herd.filter(isGrown);
        const pairs = grown.filter((entity) => grown.some((other) => other !== entity && animalOf(other).species === animalOf(entity).species));
        return pairs[Math.floor(chance(seed, rolls) * pairs.length)] ?? null;
    }

    bear(mother) {
        const animal = animalOf(mother);
        const { x, y } = placeOf(mother);
        const safe = this.safeAnimalSpot(x, y);
        const { species, herd, farmId, home } = animal;
        this.entityFactory.createAnimal(species, safe.x, safe.y, { herd, farmId, home, seed: Math.floor(this.roll(animal) * 1e9) });
    }

    /** The animals that come with a farm's new tier, as many as it has room for. */
    stock(farmEntity) {
        this.layFields(true);
        const { tier } = farmEntity.getComponent(FarmComponent);
        const { herd: { room }, livestock } = FARM_TIERS[tier];
        const free = room - this.animalsOf(farmEntity.id).length;
        livestock.slice(0, Math.max(0, free)).forEach((species, i) => {
            const animal = { seed: farmEntity.id * 100 + tier * 10 + i, rolls: 0 };
            const raw = this.placeOnFarm(farmEntity.id, animal);
            const { x, y } = this.safeAnimalSpot(raw.x, raw.y);
            this.entityFactory.createAnimal(species, x, y, { farmId: farmEntity.id, age: GROW_SECONDS, seed: animal.seed });
        });
    }

    // ---- walking ------------------------------------------------------------

    roll(animal) {
        return chance(animal.seed, animal.rolls++);
    }

    walkTo(entity, spot) {
        const { x, y } = placeOf(entity);
        return findWalk(this.tileMap, this.fences, { x, y }, spot);
    }

    /** Somewhere in the pen, or on the fields of a farm without one. */
    placeOnFarm(farmId, animal) {
        const { entity, pen, wheat } = this.farms.get(farmId);
        const tiles = pen?.tiles ?? wheat;
        if (tiles.length === 0) return placeOf(entity);
        const tile = tiles[Math.floor(this.roll(animal) * tiles.length)];
        const { tileSize, width } = this.tileMap;
        return {
            x: (tile % width + 0.2 + 0.6 * this.roll(animal)) * tileSize,
            y: (Math.floor(tile / width) + 0.2 + 0.6 * this.roll(animal)) * tileSize
        };
    }

    live(entity, dangersOrGetter, dt) {
        const animal = animalOf(entity);
        const at = placeOf(entity);
        at.storePrevious();
        const { tileSize } = this.tileMap;
        if (!isWalkable(this.tileMap, Math.floor(at.x / tileSize), Math.floor(at.y / tileSize))) {
            const safe = this.safeAnimalSpot(at.x, at.y);
            at.x = safe.x;
            at.y = safe.y;
            animal.path = [];
            animal.fleeing = false;
        }
        if (animal.age < GROW_SECONDS) this.grow(at, animal, dt);
        if (animal.farmId !== null && !this.farms.has(animal.farmId)) this.goWild(animal, at);
        if (animal.farmId === null && !animal.fleeing && (this.world.tick + entity.id) % LOOK_STEPS === 0) {
            const dangers = typeof dangersOrGetter === "function" ? dangersOrGetter() : (dangersOrGetter ?? this.dangers());
            this.lookOut(animal, at, dangers);
        }

        if (animal.path.length > 0) {
            this.walk(animal, at, dt);
            return;
        }
        animal.fleeing = false;
        animal.wait -= dt;
        if (animal.wait > 0) return;
        const [least, most] = GRAZE_SECONDS;
        animal.wait = least + (most - least) * this.roll(animal);
        animal.path = this.walkTo(entity, this.nextPlace(animal)) ?? [];
    }

    nextPlace(animal) {
        if (animal.farmId !== null) return this.placeOnFarm(animal.farmId, animal);
        const leader = this.leaders?.get(animal.herd);
        const { home } = leader ? animalOf(leader) : animal;
        const reach = 2 * WILD_ROAM_TILES * this.tileMap.tileSize;
        return { x: home.x + (this.roll(animal) - 0.5) * reach, y: home.y + (this.roll(animal) - 0.5) * reach };
    }

    grow(at, animal, dt) {
        animal.age = Math.min(GROW_SECONDS, animal.age + dt);
        const size = YOUNG_SIZE + (1 - YOUNG_SIZE) * grownShare(animal.age);
        at.scaleX = size;
        at.scaleY = size;
    }

    /** Its farm is gone, and the fence with it: it stays around until another farm feeds it. */
    goWild(animal, { x, y }) {
        Object.assign(animal, { herd: `farm-${animal.farmId}`, farmId: null, home: { x, y } });
    }

    walk(animal, at, dt) {
        const { walk, run } = SPECIES[animal.species];
        const { tileSize } = this.tileMap;
        const [next] = animal.path;
        const [dx, dy] = [next.x - at.x, next.y - at.y];
        const distance = Math.hypot(dx, dy);
        const step = (animal.fleeing ? run : walk) * tileSize * dt;
        const [x, y] = distance <= step ? [next.x, next.y] : [at.x + (dx / distance) * step, at.y + (dy / distance) * step];
        const tileOf = (value) => Math.floor(value / tileSize);
        const [ax, ay, bx, by] = [tileOf(at.x), tileOf(at.y), tileOf(x), tileOf(y)];
        if (!isWalkable(this.tileMap, bx, by) || ((ax !== bx || ay !== by) && !canStep(this.tileMap, this.fences, ax, ay, bx, by))) {
            animal.path = []; // something was built or opened in its way
            return;
        }
        at.x = x;
        at.y = y;
        if (distance > 0.01) at.rotation = Math.atan2(dy, dx);
        if (distance <= step) animal.path.shift();
    }

    /** Where the units on the ground are (excluding unarmed food-harvesters so wild herds do not flee them). */
    dangers() {
        const movers = getWorldEntityPools(this.world)?.movers ?? this.world.entities;
        const out = [];
        for (const entity of movers) {
            if (!entity.active || !entity.hasComponent(UnitComponent)) continue;
            if (entity.getComponent(MovementComponent)?.movementClass === "air") continue;
            const unit = entity.getComponent(UnitComponent);
            if (unit?.unitType === "food-harvester") continue;
            if (unit?.abilities?.silentToWildlife === true || isRunningSilentBattery(entity)) continue;
            if (entity.hasComponent("FoodHarvesterComponent")) continue;
            const at = placeOf(entity);
            if (at) out.push(at);
        }
        return out;
    }

    lookOut(animal, at, dangers) {
        const { tileSize } = this.tileMap;
        let nearest = null;
        let best = FLEE_TILES * tileSize;
        for (const danger of dangers) {
            const distance = Math.hypot(danger.x - at.x, danger.y - at.y);
            if (distance < best) [nearest, best] = [danger, distance];
        }
        if (!nearest) return;
        const [ux, uy] = best > 0 ? [(at.x - nearest.x) / best, (at.y - nearest.y) / best] : [1, 0];
        for (const share of [1, 0.5]) {
            for (const [cos, sin] of FLEE_TURNS) {
                const spot = {
                    x: at.x + (ux * cos - uy * sin) * FLEE_RUN_TILES * share * tileSize,
                    y: at.y + (ux * sin + uy * cos) * FLEE_RUN_TILES * share * tileSize
                };
                if (!isClearLine(this.tileMap, this.fences, at, spot)) continue;
                Object.assign(animal, { path: [spot], fleeing: true, home: { ...spot } });
                return;
            }
        }
    }

    // ---- the hunt -----------------------------------------------------------

    /** A shot animal is food for the side that shot it. */
    onEntityRemoved(entity) {
        const animal = animalOf(entity);
        const health = entity.getComponent(HealthComponent);
        if (!animal || !health?.isDead) return;
        const { x, y } = placeOf(entity);
        if (this.match.resources[health.killedBy]) {
            deliverAt(this.match, health.killedBy, x, y, "food", foodOf(animal.species, animal.age));
        }
        for (const hunter of [...this.world.entities].filter((e) => e.active && isHunter(e))) {
            const command = hunter.getComponent(CommandComponent);
            if (command?.currentCommand === "attack" && command.commandTarget?.targetId === entity.id) this.huntOn(hunter, command, animal);
        }
    }

    /** On a hunt (not after an order to shoot this one animal) the next of the same herd is the target. */
    huntOn(hunter, command, { herd, farmId }) {
        const { x, y } = placeOf(hunter);
        const hunterOwner = hunter.getComponent(UnitComponent);
        const next = command.commandTarget.hunt && this.nearestQuarry(
            hunterOwner.playerId ?? hunterOwner.faction, x, y, NEXT_QUARRY_TILES * this.tileMap.tileSize,
            (other) => other.farmId === farmId && other.herd === herd
        );
        hunter.getComponent(CombatComponent).target = next || null;
        if (next) command.commandTarget = { ...command.commandTarget, targetId: next.id };
        else command.finishCommand(this.world);
    }
}
