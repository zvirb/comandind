/**
 * Cover a retreat (U62, docs/gameplay/teams-and-parade.md): nobody is shot in the back while the others just leave.
 *
 * An order that leads away from enemies who reach the team is a retreat. Smoke comes first: a Smoke Truck lays its
 * screen, and each tank has one small puff, for a comrade who is hurt or on foot before it is for itself. Trucks,
 * loaded carriers, the hurt and the slow drive at once. The others go back by halves: one stands and shoots while the
 * other drives, as long as they would win that fight. Whoever no enemy can aim at any more just drives.
 *
 * Carriers wait for soldiers of the team beside them, who get in. That it drives backwards for some tiles is the thick
 * side's work (U54). The same order a second time means run: everybody at once, at full speed.
 */

import { CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent } from "../Component.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { smokeGeneratorOf } from "../combat/SmokeSystem.js";
import { isAimLostInSmoke } from "../combat/targeting.js";
import { TransportComponent, canCarryUnit, giveUpBoarding } from "../transport/UnitTransportSystem.js";
import { halvesOf } from "./Leapfrog.js";
import { killsTanks } from "./ShieldEachOther.js";
import { isStepping } from "./teamSteps.js";

/** `rules.json` has the same numbers under `retreat`. */
export const RETREAT_DEFAULTS = Object.freeze({
    spareTiles: 1,
    awayShare: 0.3,
    lookTiles: 6,
    hurtShare: 0.5,
    slowShare: 0.7,
    holdSeconds: 2.5,
    puffTiles: 1,
    puffSeconds: 6,
    puffAgainSeconds: 60,
    puffAheadTiles: 1.6,
    puffReachTiles: 4,
    waitSeconds: 5,
    boardTiles: 4
});

/** While one half stands the whole team loses a little more than half of its time. */
const HALF_SLOWS = 0.6;

const at = (entity) => entity.getComponent(TransformComponent);
const combatOf = (entity) => entity.getComponent(CombatComponent);
const movementOf = (entity) => entity.getComponent(MovementComponent);
const ordersOf = (entity) => entity.getComponent(CommandComponent);
const far = (a, b) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
const middleOf = (entities) => ({ x: entities.reduce((sum, one) => sum + at(one).x, 0) / entities.length, y: entities.reduce((sum, one) => sum + at(one).y, 0) / entities.length });
const isLoaded = (entity) => (entity.getComponent(TransportComponent)?.passengerIds?.length ?? 0) > 0;
const isOnFoot = (entity) => movementOf(entity)?.movementClass === "infantry";
const healthShare = (entity) => entity.getComponent(HealthComponent).currentHealth / entity.getComponent(HealthComponent).maxHealth;
/** On its way into a carrier of its team, with the place where it was sent in mind. */
const isBoarding = (entity) => ordersOf(entity)?.currentCommand === "load_transport" && ordersOf(entity).commandTarget?.untilMs !== undefined;
/** Tanks carry one smoke charge each: on tracks, and with a gun. */
export const hasPuff = (entity) => movementOf(entity)?.movementClass === "tracked" && (combatOf(entity)?.damage ?? 0) > 0;

export class Retreat {
    constructor(world, { eyes, leapfrog, tileMap = null, rules = null } = {}) {
        this.id = "retreat";
        this.world = world;
        this.eyes = eyes;
        this.leapfrog = leapfrog; // who would win, and who has a target
        this.tileMap = tileMap;
        this.rules = { ...RETREAT_DEFAULTS, ...rules };
    }

    get tileSize() {
        return this.tileMap?.tileSize ?? this.world.tileMap?.tileSize ?? DEFAULT_TILE_SIZE;
    }

    look(group) {
        if (group.settings?.pace === "fast") return null;
        const members = group.movers.filter((entity) => {
            const movement = movementOf(entity);
            const orders = ordersOf(entity);
            return movement && movement.movementClass !== "air" && movement.movementClass !== "naval" && entity.hasComponent(HealthComponent) && !isStepping(entity)
                && ((["move", "retreat"].includes(orders?.currentCommand) && movement.isMoving && !orders.commandTarget?.fast) || isBoarding(entity));
        });
        if (members.length < 2) return null;
        // Aircraft are the umbrella's work (U56), and nobody gets away from them
        const foes = this.eyes.enemiesNear(group, members).filter((enemy) => movementOf(enemy)?.movementClass !== "air" && members.some((entity) => this.reaches(enemy, entity)));
        if (foes.length === 0) return null;
        const centre = middleOf(foes);
        const leaving = members.filter((entity) => isBoarding(entity) || this.leadsAway(entity, centre));
        return leaving.length * 2 > members.length ? { enemies: foes.map(({ id }) => id), foes, members: leaving } : null;
    }

    reaches(enemy, entity) {
        return far(at(enemy), at(entity)) <= combatOf(enemy).range + this.rules.spareTiles * this.tileSize;
    }

    /** Whether the next stretch of its way, and its end, lead away from there. */
    leadsAway(entity, from) {
        const { path, pathIndex, targetX, targetY } = movementOf(entity);
        const here = at(entity);
        const points = path.length > 0 ? path.slice(pathIndex) : [{ x: targetX, y: targetY }];
        const ahead = points.find((point) => far(point, here) >= this.rules.lookTiles * this.tileSize) ?? points[points.length - 1];
        if (!ahead) return false;
        const gains = far(ahead, from) - far(here, from);
        return gains > this.rules.awayShare * far(ahead, here) && far(points[points.length - 1], from) > far(here, from);
    }

    act(group, { foes, members }) {
        const { now, notes } = group;
        for (const entity of group.members) if (movementOf(entity) && !members.includes(entity)) movementOf(entity).teamHold = false;
        this.laySmoke(members, foes, now);
        const inDanger = new Set(members.filter((entity) => foes.some((foe) => this.reaches(foe, entity) && !isAimLostInSmoke(foe, entity, this.world, this.tileSize))).map(({ id }) => id));
        const waiting = this.board(group, members, now);
        const speeds = members.map((entity) => movementOf(entity).speed).sort((a, b) => a - b);
        const slow = speeds[Math.floor(speeds.length / 2)] * this.rules.slowShare;
        const fit = members.filter((entity) => (combatOf(entity)?.damage ?? 0) > 0 && !isLoaded(entity) && healthShare(entity) > this.rules.hurtShare && movementOf(entity).speed >= slow);
        const isStrong = fit.length >= 2 && inDanger.size > 0 && this.leapfrog.isStronger(fit, foes);
        if (isStrong && (!notes.halves || !this.leapfrog.areBothThere(fit, notes.halves))) {
            notes.halves = halvesOf(fit.map((entity) => ({ id: entity.id, killsTanks: killsTanks(entity), isLoaded: false, side: 0 })));
            Object.assign(notes, { half: 1, sinceMs: now });
        }
        if (isStrong && now - notes.sinceMs >= this.rules.holdSeconds * 1000) Object.assign(notes, { half: 1 - notes.half, sinceMs: now });
        let held = 0;
        for (const entity of members) {
            const covers = isStrong && fit.includes(entity) && (notes.halves[entity.id] ?? 0) === notes.half && this.leapfrog.hasTarget(entity);
            const holds = covers || waiting.has(entity.id);
            movementOf(entity).teamHold = holds;
            if (holds) held++;
        }
        return held > 0 ? HALF_SLOWS : 0;
    }

    // ------------------------------------------------------------ smoke
    /** The truck's wall for everybody, or else a tank's puff for those who need it most. */
    laySmoke(members, foes, now) {
        const smoke = this.world.smokeSystem;
        if (!smoke) return;
        for (const entity of members) if (smokeGeneratorOf(entity) && smoke.lay(entity)) return;
        const size = this.tileSize;
        const need = (entity) => (healthShare(entity) <= this.rules.hurtShare ? 0 : isOnFoot(entity) ? 1 : 2);
        const ready = members.filter((entity) => hasPuff(entity) && smoke.waitMs(entity) === 0);
        for (const entity of [...members].sort((a, b) => need(a) - need(b) || healthShare(a) - healthShare(b) || a.id - b.id)) {
            if (ready.length === 0) return;
            const foe = this.nearest(entity, foes.filter((other) => this.reaches(other, entity) && !isAimLostInSmoke(other, entity, this.world, size)));
            if (!foe) continue;
            const tank = ready.includes(entity) ? entity : this.nearest(entity, ready.filter((other) => far(at(other), at(entity)) <= this.rules.puffReachTiles * size));
            if (!tank) continue;
            const [here, there] = [at(entity), at(foe)];
            const way = Math.max(1, far(here, there));
            const ahead = Math.min(this.rules.puffAheadTiles * size, way / 2);
            smoke.puff(tank, { x: here.x + (there.x - here.x) / way * ahead, y: here.y + (there.y - here.y) / way * ahead }, this.rules);
            ready.splice(ready.indexOf(tank), 1);
        }
    }

    nearest(entity, others) {
        return others.reduce((best, other) => (!best || far(at(other), at(entity)) < far(at(best), at(entity)) ? other : best), null);
    }

    // ------------------------------------------------------------ carriers
    /**
     * Soldiers beside a carrier of the team with a free seat get in, and it waits for them a little. Who waits now?
     * The place where a soldier was sent stays in its order, for when it doesn't get in.
     */
    board(group, members, now) {
        const isNew = !group.notes.hasBoarded;
        group.notes.hasBoarded = true;
        for (const carrier of isNew ? members.filter((entity) => entity.hasComponent(TransportComponent)) : []) {
            const transport = carrier.getComponent(TransportComponent);
            const near = members.filter((entity) => isOnFoot(entity) && !isBoarding(entity) && far(at(entity), at(carrier)) <= this.rules.boardTiles * this.tileSize && canCarryUnit(carrier, entity, null, this.world));
            near.sort((a, b) => healthShare(a) - healthShare(b) || a.id - b.id);
            for (const soldier of near.slice(0, Math.max(0, transport.capacity - transport.passengerIds.length))) {
                const { x, y } = ordersOf(soldier).commandTarget;
                ordersOf(soldier).issueCommand("load_transport", { targetId: carrier.id, x, y, untilMs: now + this.rules.waitSeconds * 1000 });
                movementOf(soldier).setTarget(at(carrier).x, at(carrier).y);
            }
        }
        const waiting = new Set();
        for (const soldier of group.members.filter(isBoarding)) {
            const { targetId, untilMs } = ordersOf(soldier).commandTarget;
            if (now < untilMs && this.world.getEntityById(targetId)?.active) waiting.add(targetId);
            else giveUpBoarding(soldier);
        }
        return waiting;
    }

    end(entities) {
        for (const entity of entities) {
            if (movementOf(entity)) movementOf(entity).teamHold = false;
            if (isBoarding(entity)) giveUpBoarding(entity);
        }
    }
}
