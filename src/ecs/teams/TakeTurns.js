/**
 * Take turns at the front (U55, docs/gameplay/teams-and-parade.md): damaged ones drop back, healthy ones step up.
 *
 * Whoever is badly damaged within reach of the enemy changes places with the healthiest of the same job behind it. The
 * healthy one drives up first, so the front is never open. Who is nearly lost goes out of reach, to a repair vehicle or
 * bay if one is near, and comes back once it is mended. Soldiers do the same if there is a doctor near.
 *
 * Who is on a turn has `UnitComponent.teamTurn`, and shielding each other (U53) leaves it alone meanwhile.
 */

import {
    BuildingComponent, CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent
} from "../Component.js";
import { canWeaponHitGround, distanceToEdge, halfSize, sideOf } from "../combat/targeting.js";
import { dangerOf, shootsInAnArc } from "./ShieldEachOther.js";
import { endStep, keepStepping, stepTo } from "./teamSteps.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";

/** Distances in tiles, health as a share. `rules.json` has the same numbers under `takeTurns`. */
export const TURNS_DEFAULTS = Object.freeze({
    changeBelow: 0.4,
    betterBy: 0.25,
    leaveBelow: 0.2,
    backAbove: 0.8,
    mostShare: 1 / 3,
    almostDone: 0.25,
    repairTiles: 15,
    doctorTiles: 10,
    safeTiles: 1.5,
    furthestTiles: 14
});

/** A healthy one that takes longer than this to come up doesn't come any more. */
const WAIT_MS = 10000;
/** Who is not mended at all for this long doesn't wait for it any more. */
const GIVE_UP_MS = 30000;
/** A turn to the left and right of straight away from the enemy: cosine and sine of 0, 25, 50 and 75 degrees. */
const TURNS = [[1, 0], [0.906, 0.423], [0.906, -0.423], [0.643, 0.766], [0.643, -0.766], [0.259, 0.966], [0.259, -0.966]];

const at = (entity) => entity.getComponent(TransformComponent);
const length = (x, y) => Math.sqrt(x * x + y * y);
const far = (a, b) => length(a.x - b.x, a.y - b.y);
const movementOf = (entity) => entity.getComponent(MovementComponent);
const unitOf = (entity) => entity.getComponent(UnitComponent);
const widthOf = (entity) => movementOf(entity).navWidth ?? 1;
const isSoldier = (entity) => movementOf(entity).movementClass === "infantry";
export const healthShare = (entity) => {
    const { currentHealth, maxHealth } = entity.getComponent(HealthComponent);
    return maxHealth > 0 ? currentHealth / maxHealth : 1;
};

/** Those of the same job can stand in for each other: soldiers, light and heavy vehicles, each with the same kind of weapon. */
export function jobOf(entity) {
    const combat = entity.getComponent(CombatComponent);
    if (!combat || !(combat.damage > 0) || !canWeaponHitGround(combat)) return null;
    const kind = isSoldier(entity) ? "soldier" : entity.getComponent(HealthComponent).armorType;
    return `${kind}/${shootsInAnArc(entity) ? "arc" : "flat"}`;
}

export class TakeTurns {
    /** `eyes` is the ShieldEachOther of the match: it knows the armed enemies in sight. */
    constructor(world, { eyes, tileMap = null, pathfinding = null, rules = null, repair = null } = {}) {
        this.id = "turns";
        this.world = world;
        this.eyes = eyes;
        this.tileMap = tileMap;
        this.pathfinding = pathfinding;
        this.rules = { ...TURNS_DEFAULTS, ...rules };
        this.repair = { bays: ["repair"], bayReach: 2, ...repair };
    }

    get tileSize() {
        return this.tileMap?.tileSize ?? this.world.tileMap?.tileSize ?? DEFAULT_TILE_SIZE;
    }

    look(group) {
        const members = group.members.filter((entity) => movementOf(entity) && movementOf(entity).movementClass !== "air" && entity.hasComponent(HealthComponent)
            && !["convoy", "scout"].includes(entity.getComponent(CommandComponent)?.currentCommand));
        const turns = group.notes?.turns ?? {};
        const isGoingOn = members.some(({ id }) => turns[id]);
        if (!isGoingOn && !members.some((entity) => healthShare(entity) < this.rules.changeBelow)) return null;
        const foes = this.eyes.enemiesNear(group, members);
        return isGoingOn || foes.length > 0 ? { about: "turns", enemies: foes.map(({ id }) => id), foes, members } : null;
    }

    act(group, { foes, members }) {
        const { now, notes } = group;
        const turns = notes.turns ??= {};
        const here = new Set(members.map(({ id }) => id));
        for (const id of Object.keys(turns)) if (!here.has(Number(id))) delete turns[id];
        for (const entity of members) if (turns[entity.id]) this.goOn(entity, turns, foes, members, now);
        if (foes.length > 0) this.begin(group, turns, foes, members);
        for (const entity of members) unitOf(entity).teamTurn = turns[entity.id]?.kind ?? null;
        return 0;
    }

    end(entities) {
        for (const entity of entities) {
            if (!unitOf(entity)?.teamTurn) continue;
            unitOf(entity).teamTurn = null;
            endStep(entity);
        }
    }

    begin(group, turns, foes, members) {
        const { rules } = this;
        const worst = foes.reduce((a, b) => (dangerOf(b, members) > dangerOf(a, members) ? b : a));
        const movers = new Set(group.movers);
        const most = Math.floor(members.length * rules.mostShare + 1e-9);
        const isLeaving = ({ kind, isThere }) => kind === "wait" || kind === "out" || kind === "home" || (kind === "back" && !isThere);
        let leaving = Object.values(turns).filter(isLeaving).length;
        const hurt = members.filter((entity) => healthShare(entity) < rules.changeBelow).sort((a, b) => healthShare(a) - healthShare(b) || a.id - b.id);
        for (const entity of hurt) {
            if (leaving >= most) return;
            const own = turns[entity.id];
            const isLost = healthShare(entity) < rules.leaveBelow;
            if ((own && !(own.kind === "back" && own.isThere && isLost)) || !movers.has(entity)) continue;
            if (this.isSentOn(entity) || this.isAlmostDone(entity) || !this.isInReach(entity, at(entity), foes)) continue;
            const doctor = isSoldier(entity) ? this.doctorFor(entity, group.side) : null;
            if (isSoldier(entity) && !doctor) continue;
            if (isLost) {
                const place = this.placeOutside(entity, foes, group, doctor);
                if (!place) continue;
                const centre = this.middleOf(members, turns, entity);
                turns[entity.id] = { kind: "out", ...place, offX: Math.round(at(entity).x - centre.x), offY: Math.round(at(entity).y - centre.y) };
                this.send(entity, place, group.now);
                leaving++;
                continue;
            }
            const other = this.healthiestBehind(entity, worst, members.filter((one) => movers.has(one) && !turns[one.id] && !this.isSentOn(one)));
            // Behind the other there have to be fewer guns on it, or the change only costs shots
            const spot = other && this.gunsOn(at(other), foes) < this.gunsOn(at(entity), foes) && foes.every((foe) => far(at(foe), at(other)) > other.getComponent(CombatComponent).range) && this.besides(entity, other, worst, members);
            if (!spot) continue;
            turns[other.id] = { kind: "front", by: entity.id, ...spot };
            turns[entity.id] = { kind: "wait", x: Math.round(at(other).x), y: Math.round(at(other).y), by: other.id, sinceMs: group.now };
            this.send(other, spot, group.now);
            leaving++;
        }
    }

    goOn(entity, turns, foes, members, now) {
        const turn = turns[entity.id];
        const isMended = healthShare(entity) >= this.rules.backAbove;
        if (turn.kind === "front" && turn.next) {
            const other = this.world.getEntityById(turn.by);
            this.isOnTheWay(entity, turn, now, true);
            if (foes.length === 0) this.finish(entity, turns);
            else if (!other?.active || far(at(other), turn.next) > this.tileSize * widthOf(entity)) {
                turns[entity.id] = { kind: "front", ...turn.next };
                this.send(entity, turn.next, now);
            } else if (!turns[turn.by]) this.finish(entity, turns); // it stays after all
        } else if (turn.kind === "front" || turn.kind === "home") {
            if (!this.isOnTheWay(entity, turn, now)) this.finish(entity, turns);
        } else if (turn.kind === "wait") {
            const other = this.world.getEntityById(turn.by);
            if (!other?.active || foes.length === 0 || now - turn.sinceMs > WAIT_MS) this.finish(entity, turns);
            else if (!turns[turn.by] || far(at(other), turns[turn.by]) < this.tileSize / 2) {
                turns[entity.id] = { kind: "back", x: turn.x, y: turn.y };
                this.send(entity, turn, now);
            }
        } else if (turn.kind === "back") {
            // Once there it fights on as it likes, so it follows the others when the enemy gives way
            turn.isThere = !this.isOnTheWay(entity, turn, now, true);
            if (isMended || foes.length === 0) this.finish(entity, turns);
        } else {
            const isThere = !this.isOnTheWay(entity, turn, now, true);
            const share = Math.round(healthShare(entity) * 1000);
            if (share > (turn.share ?? 0) || !isThere) Object.assign(turn, { share, gainMs: now });
            if (now - turn.gainMs > GIVE_UP_MS) turn.isMending = false; // the helper left, or materials are missing
            const isOver = foes.length === 0 && !turn.isMending;
            if (isMended || isOver) {
                const centre = this.middleOf(members, turns, entity);
                const home = { x: centre.x + turn.offX, y: centre.y + turn.offY };
                const place = this.isOpen(entity, home) ? home : centre;
                turns[entity.id] = { kind: "home", x: Math.round(place.x), y: Math.round(place.y) };
                this.send(entity, turns[entity.id], now);
            } else if (isThere && this.isInReach(entity, at(entity), foes)) {
                const place = this.safePlace(entity, foes);
                if (!place) return;
                Object.assign(turn, place);
                this.send(entity, place, now);
            }
        }
    }

    finish(entity, turns) {
        delete turns[entity.id];
        endStep(entity);
    }

    send(entity, place, now) {
        unitOf(entity).teamTurn = "going";
        stepTo(entity, { x: place.x, y: place.y }, now);
    }

    /** These ways are longer than a few steps, so they get their time anew for as long as they get nearer. */
    isOnTheWay(entity, turn, now, stays = false) {
        const { teamStep } = unitOf(entity);
        if (!teamStep) {
            if (!stays || far(at(entity), turn) < this.tileSize / 2) return false;
            stepTo(entity, turn, now); // another behaviour or a shove ended it
            return true;
        }
        const left = Math.round(far(at(entity), turn));
        if (left < (turn.left ?? Infinity) - this.tileSize / 2) {
            turn.left = left;
            teamStep.untilMs = now + 8000;
        }
        return keepStepping(entity, now, this.tileSize, stays);
    }

    /** Sent somewhere else, and on the way there. */
    isSentOn(entity) {
        return movementOf(entity).isMoving && !unitOf(entity).teamStep && ["move", "retreat"].includes(entity.getComponent(CommandComponent)?.currentCommand);
    }

    /** Nobody leaves while the enemy that they were sent against is nearly beaten. */
    isAlmostDone(entity) {
        const id = entity.getComponent(CommandComponent)?.commandTarget?.targetId;
        const target = id ? this.world.getEntityById(id) : null;
        return Boolean(target?.active && target.hasComponent(HealthComponent)) && healthShare(target) <= this.rules.almostDone;
    }

    gunsOn(place, foes) {
        return foes.filter((foe) => far(at(foe), place) <= (foe.getComponent(CombatComponent)?.range ?? 0)).length;
    }

    isInReach(entity, place, foes, moreTiles = 0) {
        return foes.some((foe) => far(at(foe), place) <= (foe.getComponent(CombatComponent)?.range ?? 0) + moreTiles * this.tileSize);
    }

    healthiestBehind(entity, worst, members) {
        const job = jobOf(entity);
        if (job === null) return null;
        const own = far(at(entity), at(worst));
        const least = healthShare(entity) + this.rules.betterBy;
        return members.filter((one) => one !== entity && jobOf(one) === job && healthShare(one) >= least && far(at(one), at(worst)) > own + this.tileSize)
            .sort((a, b) => healthShare(b) - healthShare(a) || far(at(a), at(entity)) - far(at(b), at(entity)) || a.id - b.id)[0] ?? null;
    }

    /**
     * Room for the healthy one beside the damaged one, level with it. In a close row it waits behind the gap and takes
     * the place (`next`) once that is free. Null on a way too narrow to pass.
     */
    besides(entity, other, worst, members) {
        const here = at(entity);
        const [dx, dy] = [at(worst).x - here.x, at(worst).y - here.y];
        const size = length(dx, dy);
        if (size < 1) return null;
        const wide = (widthOf(entity) + widthOf(other)) / 2;
        const back = (widthOf(entity) + 0.2) * this.tileSize;
        const spotAt = (aside, behind) => ({ x: Math.round(here.x - (dy * aside * this.tileSize + dx * behind) / size), y: Math.round(here.y + (dx * aside * this.tileSize - dy * behind) / size) });
        const next = { x: Math.round(here.x), y: Math.round(here.y) };
        const isTaken = (spot) => members.some((one) => one !== other && one !== entity && far(at(one), spot) < (widthOf(one) + widthOf(other)) / 2 * this.tileSize);
        const best = (spots) => spots.filter((spot) => !isTaken(spot) && this.canDrive(other, at(other), spot)).sort((a, b) => far(a, at(other)) - far(b, at(other)))[0];
        const beside = (gap) => best([spotAt(wide + gap, 0), spotAt(-wide - gap, 0)]);
        return beside(0.3) ?? beside(0.05) ?? best([{ ...spotAt(wide, back), next }, { ...spotAt(-wide, back), next }]) ?? null;
    }

    /** Where somebody who is nearly lost goes: to be mended if that is near and out of reach, else just out of reach. */
    placeOutside(entity, foes, group, doctor) {
        if (!group.settings?.off.includes("repair")) {
            const place = doctor ? this.beside(entity, at(doctor), 1) : this.repairPlace(entity, group.side, foes);
            if (place && !this.isInReach(entity, place, foes)) return { ...place, isMending: true };
        }
        return this.safePlace(entity, foes);
    }

    repairPlace(entity, side, foes) {
        const { tileSize, rules, repair } = this;
        const most = rules.repairTiles * tileSize;
        let best = null;
        for (const one of this.world.entities) {
            if (!one.active || one === entity || sideOf(one) !== side || !one.hasComponent(TransformComponent)) continue;
            const building = one.getComponent(BuildingComponent);
            const radius = unitOf(one)?.abilities?.fieldVehicleRepair?.radiusTiles;
            const isBay = building && (building.isRepairBay ?? repair.bays.includes(building.buildingType)) && !building.constructing && building.powered !== false;
            if (!isBay && !(radius > 0)) continue;
            const way = building ? distanceToEdge(at(entity).x, at(entity).y, { x: at(one).x, y: at(one).y, ...halfSize(one) }) : far(at(entity), at(one));
            if (way > most || (best && (way > best.way || (way === best.way && one.id > best.id)))) continue;
            const half = building ? halfSize(one) : null;
            const apart = building ? Math.max(half.halfW, half.halfH) / tileSize + repair.bayReach * 0.6 : Math.max(widthOf(entity), radius * 0.6);
            const place = this.beside(entity, at(one), apart);
            if (place && !this.isInReach(entity, place, foes)) best = { way, id: one.id, place };
        }
        return best?.place ?? null;
    }

    /** A free place so many tiles from a point, on the side that is nearest. */
    beside(entity, { x, y }, tiles) {
        const here = at(entity);
        const size = length(here.x - x, here.y - y);
        if (size <= tiles * this.tileSize) return { x: Math.round(here.x), y: Math.round(here.y) };
        return this.around({ x: (here.x - x) / size, y: (here.y - y) / size }, { x, y }, tiles, (place) => this.isOpen(entity, place));
    }

    around(way, { x, y }, tiles, isGood) {
        for (const [cos, sin] of TURNS) {
            const place = { x: Math.round(x + (way.x * cos - way.y * sin) * tiles * this.tileSize), y: Math.round(y + (way.y * cos + way.x * sin) * tiles * this.tileSize) };
            if (isGood(place)) return place;
        }
        return null;
    }

    /** The nearest place that no enemy in sight reaches. */
    safePlace(entity, foes) {
        const here = at(entity);
        let way = foes.reduce((sum, foe) => {
            const size = Math.max(1, far(here, at(foe)));
            return { x: sum.x + (here.x - at(foe).x) / size, y: sum.y + (here.y - at(foe).y) / size };
        }, { x: 0, y: 0 });
        const size = length(way.x, way.y);
        way = size < 1e-6 ? { x: 1, y: 0 } : { x: way.x / size, y: way.y / size };
        for (let tiles = 2; tiles <= this.rules.furthestTiles; tiles++) {
            const place = this.around(way, here, tiles, (spot) => !this.isInReach(entity, spot, foes, this.rules.safeTiles) && this.isOpen(entity, spot));
            if (place) return place;
        }
        return null;
    }

    doctorFor(entity, side) {
        const most = this.rules.doctorTiles * this.tileSize;
        let best = null;
        for (const one of this.world.entities) {
            if (!one.active || one === entity || !unitOf(one)?.abilities?.healsInfantry || sideOf(one) !== side || !one.hasComponent(TransformComponent)) continue;
            const way = far(at(one), at(entity));
            if (way <= most && (!best || way < best.way || (way === best.way && one.id < best.one.id))) best = { one, way };
        }
        return best?.one ?? null;
    }

    /** The middle of those who stayed. */
    middleOf(members, turns, except) {
        const list = members.filter((one) => one !== except && !["out", "home"].includes(turns[one.id]?.kind));
        if (list.length === 0) return { x: at(except).x, y: at(except).y };
        const sum = list.reduce(({ x, y }, one) => ({ x: x + at(one).x, y: y + at(one).y }), { x: 0, y: 0 });
        return { x: sum.x / list.length, y: sum.y / list.length };
    }

    isOpen(entity, place) {
        if (this.tileMap && !this.tileMap.inBounds(Math.floor(place.x / this.tileSize), Math.floor(place.y / this.tileSize))) return false;
        return this.canDrive(entity, place, place);
    }

    canDrive(entity, from, to) {
        const { movementClass, navWidth } = movementOf(entity);
        return !this.pathfinding?.nav || this.pathfinding.canDrive({ movementClass, navWidth }, from, to);
    }
}
