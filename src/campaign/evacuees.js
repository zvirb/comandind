/**
 * Families that walk to safety in a mission (CM24).
 *
 * Each person is a real unit of the match, so walls stop them, shots can hit
 * them and a saved match keeps them. A group waits at home until an event lets
 * it go (`release-evacuees`), walks to the gate and on to the relief camp. It
 * lies down while there is shooting close by, and goes on when it is quiet.
 *
 * Pure deterministic module: no DOM, PixiJS, wall clock or Math.random.
 */

import { CombatComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../ecs/Component.js";
import { areSidesEnemies, sideOf } from "../ecs/combat/targeting.js";
import { haltUnit, orderUnitTo } from "./missionOrders.js";

export const DANGER_TILES = 8;
/** How long after the last armed enemy left they stay down. */
export const CALM_SECONDS = 4;
/** A group that gets no closer for this long has no way through. */
export const SHUT_OUT_SECONDS = 15;
const ORDER_SECONDS = 3;
const SPREAD = [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];

export const evacueeTag = (groupId) => `evacuee:${groupId}`;

export function createEvacueeGroups(specs = []) {
    return specs.map((spec) => ({
        id: spec.id,
        name: spec.name || "A family",
        unitType: spec.unitType || "civilian",
        total: spec.total,
        minSurvivors: spec.minSurvivors ?? spec.total,
        start: { ...spec.start },
        gate: { ...spec.gate },
        reliefCamp: { ...spec.reliefCamp },
        status: spec.startsWaiting === false ? "walking" : "waiting", // waiting | walking | arrived | failed
        spawned: false,
        passedGate: false,
        hiding: false,
        shutOut: false,
        arrived: 0,
        lost: 0,
        calmSeconds: CALM_SECONDS,
        orderSeconds: 0,
        nearest: null,
        stuckSeconds: 0
    }));
}

const isAlive = (entity) => {
    if (!entity?.active || entity.destroyed) return false;
    const health = entity.getComponent(HealthComponent);
    return !health || (!health.isDead && health.currentHealth > 0);
};

export function membersOf(group, entities) {
    const tag = evacueeTag(group.id);
    return entities.filter((entity) => isAlive(entity) && entity.getComponent(UnitComponent)?.missionTag === tag);
}

export function releaseEvacuees(group) {
    if (group?.status !== "waiting") return false;
    group.status = "walking";
    group.orderSeconds = 0;
    return true;
}

const centreOf = ({ tx, ty }, tileSize) => ({ x: (tx + 0.5) * tileSize, y: (ty + 0.5) * tileSize });

/** Walkable tiles round a place, the place first, so that a family doesn't aim at one spot. */
function spotsAround(place, count, tileMap) {
    const spots = [];
    for (let ring = 1; spots.length < count && ring <= 4; ring++) {
        for (const [dx, dy] of SPREAD) {
            const tx = place.tx + dx * ring;
            const ty = place.ty + dy * ring;
            if (spots.some((spot) => spot.tx === tx && spot.ty === ty)) continue;
            if (!tileMap || tileMap.isPassable(tx, ty, "infantry")) spots.push({ tx, ty });
        }
    }
    return spots.length > 0 ? spots : [{ tx: place.tx, ty: place.ty }];
}

function spawnGroup(group, { spawn, tileMap }) {
    const spots = spotsAround(group.start, group.total, tileMap);
    for (let i = 0; i < group.total; i++) {
        const { tx, ty } = spots[i % spots.length];
        spawn({ kind: "unit", type: group.unitType, owner: "neutral", tx, ty, tag: evacueeTag(group.id) });
    }
    group.spawned = true;
}

/** Whether somebody armed who is at war with the player stands close to any of them. */
function isInDanger(members, armed, tileSize) {
    const reach = DANGER_TILES * tileSize;
    return members.some((member) => {
        const at = member.getComponent(TransformComponent);
        return armed.some((enemy) => {
            const there = enemy.getComponent(TransformComponent);
            return Math.hypot(there.x - at.x, there.y - at.y) <= reach;
        });
    });
}

/**
 * Move every group on by `dt` seconds. What happened comes back as
 * `{ type: "gate" | "arrived" | "failed" | "lost" | "hiding" | "shut-out", group }`.
 */
export function stepEvacuees(groups, { entities, armed = [], tileMap = null, tileSize, dt, spawn, remove }) {
    const happened = [];
    for (const group of groups) {
        if (!group.spawned) {
            spawnGroup(group, { spawn, tileMap });
            continue;
        }
        if (group.status === "arrived" || group.status === "failed") continue;
        let members = membersOf(group, entities);

        const camp = centreOf(group.reliefCamp, tileSize);
        const campReach = (group.reliefCamp.radius ?? 2) * tileSize;
        if (group.passedGate) {
            const atCamp = members.filter((member) => {
                const at = member.getComponent(TransformComponent);
                return Math.hypot(at.x - camp.x, at.y - camp.y) <= campReach;
            });
            group.arrived += atCamp.length;
            atCamp.forEach(remove); // into the tents
            members = members.filter((member) => !atCamp.includes(member));
        }

        const lost = group.total - group.arrived - members.length;
        if (lost > group.lost) {
            group.lost = lost;
            happened.push({ type: "lost", group });
        }
        if (group.total - group.lost < group.minSurvivors) {
            group.status = "failed";
            happened.push({ type: "failed", group });
            continue;
        }
        if (group.status !== "walking") continue;
        if (members.length === 0) {
            group.status = "arrived";
            group.hiding = false;
            group.shutOut = false;
            happened.push({ type: "arrived", group });
            continue;
        }

        group.calmSeconds = isInDanger(members, armed, tileSize) ? 0 : group.calmSeconds + dt;
        const hides = group.calmSeconds < CALM_SECONDS;
        if (hides && !group.hiding) {
            members.forEach(haltUnit);
            happened.push({ type: "hiding", group });
        }
        if (!hides && group.hiding) group.orderSeconds = 0;
        group.hiding = hides;
        if (hides) continue;

        const gate = centreOf(group.gate, tileSize);
        const gateReach = (group.gate.radius ?? 2) * tileSize;
        const distanceTo = (place) => members.map((member) => {
            const at = member.getComponent(TransformComponent);
            return Math.hypot(at.x - place.x, at.y - place.y);
        });
        if (!group.passedGate && Math.min(...distanceTo(gate)) <= gateReach) {
            group.passedGate = true;
            group.nearest = null;
            group.orderSeconds = 0;
            happened.push({ type: "gate", group });
        }

        const goal = group.passedGate ? group.reliefCamp : group.gate;
        const away = distanceTo(centreOf(goal, tileSize)).reduce((sum, far) => sum + far, 0) / members.length;
        if (group.nearest === null || away < group.nearest - tileSize / 2) {
            group.nearest = away;
            group.stuckSeconds = 0;
            group.shutOut = false;
        } else {
            group.stuckSeconds += dt;
            if (group.stuckSeconds >= SHUT_OUT_SECONDS && !group.shutOut) {
                group.shutOut = true;
                happened.push({ type: "shut-out", group });
            }
        }

        group.orderSeconds -= dt;
        if (group.orderSeconds > 0) continue;
        group.orderSeconds = ORDER_SECONDS;
        const spots = spotsAround(goal, members.length, tileMap);
        members.forEach((member, i) => {
            const spot = centreOf(spots[i % spots.length], tileSize);
            const movement = member.getComponent(MovementComponent);
            const isOnWay = movement?.isMoving && movement.targetX === spot.x && movement.targetY === spot.y;
            if (!isOnWay) orderUnitTo(member, "move", spot);
        });
    }
    return happened;
}

/** The armed units at war with `playerSide`, for the families to hide from. */
export function armedEnemiesOf(playerSide, entities, world) {
    return entities.filter((entity) => {
        const unit = entity.getComponent(UnitComponent);
        return unit && entity.getComponent(CombatComponent) && areSidesEnemies(playerSide, sideOf(entity), world, null, unit.team);
    });
}

export function shiftEvacuees(groups, { dx, dy }) {
    for (const group of groups) {
        for (const key of ["start", "gate", "reliefCamp"]) {
            group[key].tx += dx;
            group[key].ty += dy;
        }
        group.nearest = null;
    }
}
