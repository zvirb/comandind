/**
 * What a group does for each of the 24 commands (LC02, docs/gameplay/ai-commands.md). Each play is called once a second
 * with the `Group`, looks at `task.phase`, and gives orders. What it must remember is in `task.data` (plain numbers,
 * so that a save keeps it). Nothing here knows more than the side does.
 */

import { BuildingComponent, CombatComponent, CommandComponent, MovementComponent, TransformComponent, UnitComponent } from "../../Component.js";
import { COMMAND_TYPES } from "../../../core/CommandSystem.js";
import { isMineClearerUnit, isMineEntity } from "../../combat/MineSystem.js";
import { STANCES } from "../../combat/stances.js";
import { canReach, isInRange, sideOf } from "../../combat/targeting.js";
import { isWorkVehicle } from "../../economy/workVehicleRules.js";
import { Group, ROUND } from "./Group.js";

const at = (entity) => entity.getComponent(TransformComponent);
const combatOf = (entity) => entity.getComponent(CombatComponent);
const SUPPLY_LINES = /pylon|substation|rail|pipe|sea-cable|supply-de|supply-dump|platform-piece/;
const INCOME = /refinery|ore-works|crushing-yard|assay-smelter|farm|supply-de|supply-dump/;
const nearest = (list, place) => list.reduce((best, entry) => (!best || Group.far(entry, place) < Group.far(best, place) ? entry : best), null);
const isMobileGun = (enemy) => enemy.combat && enemy.isMobile;

// ------------------------------------------------------------ raids: come, strike, leave, come again

/**
 * @param {Group} g
 * @param {() => {id: number, x: number, y: number, type: string}|null} pick - what to strike next
 * @param {{strikeS?: number, restS?: number, outTiles?: number, where?: () => {x: number, y: number}}} how
 */
function raid(g, pick, { strikeS = 25, restS = 8, outTiles = 16, where = undefined } = {}) {
    const { task, data } = g;
    g.keepBack();
    if (task.phase === "start") g.phase("look");
    if (task.phase === "look") {
        const next = pick();
        if (!next) {
            if (!g.search(where?.())) g.say("nothing_found");
            return;
        }
        data.goal = { id: next.id, x: next.x, y: next.y, type: next.type };
        g.phase("go");
    }
    const { goal } = data;
    const defenders = g.armedNear(g.centre, 10);
    if (task.phase === "go") {
        g.say("approach", { type: goal.type });
        const seen = g.enemies.find(({ id }) => id === goal.id);
        if (seen) Object.assign(goal, { x: seen.x, y: seen.y });
        if (defenders.some(({ id }) => id !== goal.id) && g.isTooMuch(defenders)) {
            leave(g, outTiles);
            return;
        }
        if (g.lead.some((entity) => g.far(at(entity), goal) <= Math.max(5, combatOf(entity)?.range / g.tile + 3))) {
            data.healthThen = g.health;
            g.phase("strike");
        } else if (!seen && g.system.sees(g.side, goal)) {
            g.phase("look"); // it has gone elsewhere
            return;
        } else {
            g.move(goal, g.fighters);
            return;
        }
    }
    if (task.phase === "strike") {
        g.say("strike", { type: goal.type });
        g.stance(STANCES.GUARD);
        const lost = data.healthThen - g.health;
        if (lost > task.healthAtStart * g.bold.strikeLoss || g.inPhase > strikeS || (defenders.length > 0 && g.isTooMuch(defenders))) {
            leave(g, outTiles);
            return;
        }
        if (g.strike(goal)) return;
        if (!g.world.getEntityById(goal.id)?.active) data.hits = (data.hits ?? 0) + 1;
        const next = pick();
        if (next && g.far(next) <= 12 && g.inPhase < strikeS * 0.7) data.goal = { id: next.id, x: next.x, y: next.y, type: next.type };
        else leave(g, outTiles);
        return;
    }
    if (task.phase === "leave") {
        g.say("leave");
        g.move(data.out, g.fighters);
        if (!g.isThere(data.out) && g.inPhase < 25) return;
        g.phase("rest");
    }
    if (task.phase === "rest") {
        g.say("rest");
        if (defenders.length > 0 && !g.isTooMuch(defenders)) g.sweep(nearest(defenders, g.centre));
        else if (defenders.length > 0 && g.inPhase > 2) leave(g, outTiles);
        else if (g.inPhase >= restS && !g.doneOnce("done", { hits: data.hits ?? 0 })) g.phase("look");
    }
}

function leave(g, tiles) {
    const { data } = g;
    data.raids = (data.raids ?? 0) + 1;
    data.last = data.goal?.id ?? null;
    data.out = g.awayFrom(data.goal ?? g.enemyBase(), tiles);
    g.task.phase = "";
    g.phase("leave");
    g.stance(STANCES.RETURN_FIRE);
    g.move(data.out, g.fighters);
}

/** The best of several things to strike: few guns over it, near, and not the same as the last time. */
function weakest(g, list) {
    let best = null;
    for (const entry of list) {
        const guns = g.guns.filter((gun) => gun.id !== entry.id && Group.far(gun, entry) <= gun.r).length;
        const score = guns * 25 + g.far(entry) + (entry.id === g.data.last ? 30 : 0) + (g.task.place ? g.far(entry, g.task.place) * 2 : 0);
        if (!best || score < best.score) best = { ...entry, score };
    }
    return best;
}

const canStrike = (g, enemy) => g.fighters.some((entity) => canReach(combatOf(entity), enemy.entity));

// ------------------------------------------------------------ helpers of the other plays

/** What a command was pointed at: an enemy in sight or known, a place, or the edge of the enemy base. */
function aimOf(g) {
    const { task, data } = g;
    if (task.targetId) {
        const entity = g.world.getEntityById(task.targetId);
        const seen = g.enemies.find(({ id }) => id === task.targetId);
        const known = g.known.find(({ id }) => id === task.targetId);
        if (seen || known) data.aim = { id: task.targetId, x: (seen ?? known).x, y: (seen ?? known).y, type: (seen ?? known).type };
        else if (!entity?.active || (data.aim && g.system.sees(g.side, data.aim))) data.aim = null;
        return data.aim ?? null;
    }
    if (task.place) return task.place;
    return null;
}

/** Fight everybody near a place, the guns first. False when nobody is left there. */
function clear(g, place, tiles, units = g.fighters) {
    const left = g.enemies.filter((enemy) => !enemy.isBarrier && g.far(enemy, place) <= tiles && canStrike(g, enemy));
    if (left.length === 0) return false;
    const armed = left.filter(({ combat }) => combat);
    g.attack(nearest(armed.length > 0 ? armed : left, g.centre).entity, units);
    return true;
}

const ownUnits = (g) => g.system.ownOf(g.side).filter((entity) => entity.hasComponent(MovementComponent) && !g.task.ids.includes(entity.id));
const workOf = (g) => g.system.ownOf(g.side).filter((entity) => isWorkVehicle(entity) || entity.hasComponent("MobileMineComponent") || INCOME.test(entity.getComponent(BuildingComponent)?.buildingType ?? ""));

/** Own units and buildings that somebody shoots at now, with who does it. */
function underFire(g) {
    const hit = new Map();
    for (const enemy of g.enemies) {
        const target = enemy.combat?.target;
        if (target?.active && sideOf(target) === g.side && isInRange(enemy.entity, target, g.map)) hit.set(target.id, { entity: target, by: (hit.get(target.id)?.by ?? 0) + 1 });
    }
    for (const entity of g.system.ownOf(g.side)) {
        const combat = combatOf(entity);
        if (combat?.lastAttackerId && g.now - combat.lastAttackedAtMs < 4000 && !hit.has(entity.id)) hit.set(entity.id, { entity, by: 1 });
    }
    return [...hit.values()].filter(({ entity }) => !g.task.ids.includes(entity.id)).sort((a, b) => a.entity.id - b.entity.id);
}

const HEADINGS = ["east", "south_east", "south", "south_west", "west", "north_west", "north", "north_east"];
function headingOf(from, to) {
    let best = 0;
    ROUND.forEach(([x, y], i) => {
        const [dx, dy] = [to.x - from.x, to.y - from.y];
        if (dx * x + dy * y > dx * ROUND[best][0] + dy * ROUND[best][1]) best = i;
    });
    return HEADINGS[best];
}

/** Wait at home until something happens. */
function waitAt(g, place, say) {
    g.say(say);
    g.stance(STANCES.GUARD);
    if (g.far(place) > 6) g.sweep(place, g.units);
}

/** The narrowest gap near a place: its middle, the direction of the way through it, and how wide it is in tiles. */
export function narrowest(map, place, movementClass = "tracked", within = 6, most = 14) {
    const { tileSize } = map;
    const [cx, cy] = [Math.floor(place.x / tileSize), Math.floor(place.y / tileSize)];
    const free = (x, y) => map.inBounds(x, y) && map.isPassable(x, y, movementClass, { ignoreOccupancy: true });
    const run = (x, y, dx, dy, limit) => {
        let steps = 0;
        while (steps < limit && free(x + dx * (steps + 1), y + dy * (steps + 1))) steps++;
        return steps;
    };
    let best = null;
    for (let y = cy - within; y <= cy + within; y++) {
        for (let x = cx - within; x <= cx + within; x++) {
            if (!free(x, y)) continue;
            for (const [dx, dy, size] of [[1, 0, 1], [0, 1, 1], [1, 1, 1.4142], [1, -1, 1.4142]]) {
                const [a, b] = [run(x, y, -dx, -dy, most), run(x, y, dx, dy, most)];
                const width = (a + b + 1) * size;
                if (a >= most || b >= most || width > most) continue;
                // There has to be a way through it, not only a corner
                if (run(x, y, dy, -dx, 4) < 3 || run(x, y, -dy, dx, 4) < 3) continue;
                const off = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);
                const score = width * 2 + off;
                if (best && score >= best.score) continue;
                const shift = (b - a) / 2;
                best = { score, width, x: (x + 0.5 + dx * shift) * tileSize, y: (y + 0.5 + dy * shift) * tileSize, way: [-dy / size, dx / size] };
            }
        }
    }
    return best;
}

// ------------------------------------------------------------ the 24 commands

export const PLAYS = Object.freeze({
    harass_base(g) {
        raid(g, () => weakest(g, g.known.filter((entry) => !g.task.place || g.far(entry, g.task.place) <= 25)));
    },

    harass_harvest(g) {
        const pick = () => {
            const seen = g.enemies.filter((enemy) => enemy.kind === "truck" && canStrike(g, enemy));
            return weakest(g, seen.length > 0 ? seen : g.known.filter(({ type }) => INCOME.test(type)));
        };
        raid(g, pick, { strikeS: 20 });
    },

    cut_supply(g) {
        const pick = () => {
            const trucks = g.enemies.filter(({ type, entity }) => /supply|oil-tanker|cargo|train/.test(type) && entity.hasComponent(MovementComponent));
            const lines = g.known.filter(({ type }) => SUPPLY_LINES.test(type));
            const base = g.enemyBase();
            // Out in the country before inside the base
            const list = [...lines, ...trucks].map((entry) => ({ ...entry, out: g.far(entry, base) }));
            const open = list.filter((entry) => !g.isCovered(entry));
            return weakest(g, open.length > 0 ? open : list);
        };
        raid(g, pick, { strikeS: 35 });
    },

    hit_and_run(g) {
        const { task } = g;
        const pick = () => {
            const aim = aimOf(g);
            if (task.targetId) return aim;
            const near = aim ? g.enemies.filter((enemy) => !enemy.isBarrier && g.far(enemy, aim) <= 10 && canStrike(g, enemy)) : [];
            return weakest(g, near.length > 0 ? near : g.known.filter((entry) => !aim || g.far(entry, aim) <= 15));
        };
        if (task.targetId && !g.world.getEntityById(task.targetId)?.active) {
            g.end("target_destroyed");
            return;
        }
        raid(g, pick, { strikeS: 7, restS: 3, outTiles: 12 });
    },

    hunt(g) {
        const { task, data } = g;
        const prey = nearest(g.enemies.filter((enemy) => enemy.kind === task.kind && canStrike(g, enemy)), g.centre);
        g.keepBack();
        if (data.prey && !g.world.getEntityById(data.prey.id)?.active) {
            data.hits = (data.hits ?? 0) + 1;
            data.prey = null;
            if (g.doneOnce("done", { hits: data.hits })) return;
        }
        if (prey) {
            data.prey = { id: prey.id, x: prey.x, y: prey.y };
            g.phase("strike");
            g.say("hunt", { type: prey.type });
            g.attack(prey.entity);
            return;
        }
        g.phase("look");
        if (data.prey && !g.isThere(data.prey, 2) && g.inPhase < 40) {
            g.say("follow");
            g.move(data.prey, g.fighters);
            return;
        }
        data.prey = null;
        g.search();
    },

    patrol_base(g) {
        const { task, data } = g;
        const base = g.system.baseOf(g.side).map(at);
        const spots = base.length > 0 ? base : [task.home];
        const middle = Group.middle(spots);
        const [halfW, halfH] = [Math.max(...spots.map(({ x }) => Math.abs(x - middle.x))) + 4 * g.tile, Math.max(...spots.map(({ y }) => Math.abs(y - middle.y))) + 4 * g.tile];
        const reach = Math.sqrt(halfW * halfW + halfH * halfH) / g.tile + 8;
        const intruder = nearest(g.enemies.filter((enemy) => !enemy.isBarrier && g.far(enemy, middle) <= reach && spots.some((spot) => g.far(enemy, spot) <= 14) && canStrike(g, enemy)), g.centre);
        g.stance(STANCES.GUARD);
        if (intruder) {
            g.phase("alarm");
            g.say("alarm", { type: intruder.type });
            g.attack(intruder.entity);
            return;
        }
        g.phase("round");
        g.say("round");
        const corners = ROUND.map(([x, y]) => ({ x: middle.x + x * halfW * (x && y ? 1.2 : 1), y: middle.y + y * halfH * (x && y ? 1.2 : 1) }));
        if (data.corner === undefined) data.corner = corners.indexOf(nearest(corners, g.centre));
        for (let tries = 0; tries < corners.length; tries++) {
            const goal = g.reachable(corners[data.corner]);
            if (goal && !g.isThere(goal, 2.5) && g.now - (data.cornerMs ?? g.now) < 45000) {
                data.cornerMs ??= g.now;
                g.sweep(goal, g.units);
                return;
            }
            data.corner = (data.corner + 1) % corners.length;
            data.cornerMs = g.now;
            data.passed = (data.passed ?? 0) + 1;
            if (data.passed > corners.length && g.doneOnce()) return;
        }
    },

    ambush(g) {
        const { task, data } = g;
        const { place } = task;
        const near = g.enemies.filter((enemy) => enemy.isMobile && canStrike(g, enemy));
        if (task.phase === "start") {
            // Beside the way from the enemy, near enough to hit, on the side with cover
            const off = Math.max(2.5, Math.min(5, g.reach * 0.75));
            const way = g.towards(place, g.enemyBase(), 1);
            const [ux, uy] = [(way.x - place.x) / g.tile, (way.y - place.y) / g.tile];
            const sides = [[-uy, ux], [uy, -ux]].map(([x, y]) => g.reachable({ x: place.x + x * off * g.tile, y: place.y + y * off * g.tile })).filter(Boolean);
            const cover = (spot) => (g.world.scoutSystem?.isBesideCover(Math.floor(spot.x / g.tile), Math.floor(spot.y / g.tile)) ? 4 : 0);
            data.hide = sides.sort((a, b) => (g.far(a) - cover(a)) - (g.far(b) - cover(b)))[0] ?? place;
            data.way = [ux || 1, uy];
            g.phase("hide");
        }
        if (task.phase === "hide") {
            g.stance(STANCES.HOLD_FIRE);
            const places = g.line(g.units, data.hide, [-data.way[1], data.way[0]]);
            g.stand(places);
            const isReady = g.lead.every((entity) => g.far(at(entity), places.get(entity.id)) <= 3);
            g.say(isReady ? "waiting" : "hiding");
            if (isReady || g.inPhase > 60) g.phase("wait");
            if (g.wasHit() && near.length > 0) g.phase("spring");
        }
        if (task.phase === "wait") {
            g.say("waiting");
            const inTrap = near.filter((enemy) => g.far(enemy, place) <= 4.5 || g.lead.some((entity) => g.far(enemy, at(entity)) <= 3));
            data.aloneS = inTrap.length === 1 ? (data.aloneS ?? 0) + 1 : 0;
            if (inTrap.length >= 2 || data.aloneS > 7 || g.wasHit()) g.phase("spring");
        }
        if (task.phase === "spring") {
            g.say("spring");
            g.stance(STANCES.AGGRESSIVE);
            if (clear(g, place, 12)) data.quietMs = null;
            else {
                data.quietMs ??= g.now;
                if (g.now - data.quietMs < 4000) return;
                data.quietMs = null;
                data.hits = (data.hits ?? 0) + 1;
                if (!g.doneOnce("done", { hits: data.hits })) g.phase("hide");
            }
        }
    },

    hold_place(g) {
        const { place } = g.task;
        const enemy = nearest(g.enemies.filter((entry) => !entry.isBarrier && g.far(entry, place) <= 8 && canStrike(g, entry)), place);
        const places = g.ring(g.units, place, g.units.length === 1 ? 0 : 2 + g.units.length * 0.2);
        const near = g.fighters.filter((entity) => g.far(at(entity), place) <= 7);
        const back = g.units.filter((entity) => !enemy || !near.includes(entity));
        if (enemy && near.length > 0) {
            g.say("fight", { type: enemy.type });
            g.stance(STANCES.GUARD, near);
            g.attack(enemy.entity, near);
        } else g.say(g.isThere(place, 5, g.units) ? "holding" : "on_the_way");
        if (g.far(place) > 12) {
            g.stance(STANCES.GUARD);
            g.sweep(place, g.units);
            return;
        }
        g.stand(places, back);
        // Who stands in the ring shoots from there, and runs after nobody
        g.stance(STANCES.HOLD, back.filter((entity) => g.fighters.includes(entity) && g.far(at(entity), places.get(entity.id)) <= 2));
    },

    escort(g) {
        const { task, data } = g;
        let ward = g.world.getEntityById(data.ward ?? task.targetId);
        if (!ward?.active || g.task.ids.includes(ward.id)) {
            const wasOne = data.ward !== undefined;
            const list = ownUnits(g).filter((entity) => (wasOne ? entity.getComponent(UnitComponent)?.unitType === data.type : isWorkVehicle(entity)));
            ward = nearest(list.map((entity) => ({ entity, ...xy(entity) })), g.centre)?.entity;
            if (!ward) {
                g.end(wasOne ? "ward_lost" : "nobody_to_escort");
                return;
            }
            if (wasOne) data.lostWards = (data.lostWards ?? 0) + 1;
        }
        data.ward = ward.id;
        data.type = ward.getComponent(UnitComponent)?.unitType ?? ward.getComponent(BuildingComponent)?.buildingType;
        const enemy = nearest(g.enemies.filter((entry) => entry.combat && g.far(entry, at(ward)) <= 9 && canStrike(g, entry)), at(ward));
        task.avoids = false;
        g.stance(STANCES.GUARD);
        if (enemy) {
            g.say("fight", { type: enemy.type });
            g.attack(enemy.entity);
            return;
        }
        g.say("escorting", { type: data.type });
        g.give(g.units, `w${ward.id}`, COMMAND_TYPES.GUARD, { targetId: ward.id }, (entity) => entity.getComponent(CommandComponent).commandTarget?.targetId !== ward.id);
    },

    scout(g) {
        const { task, data } = g;
        data.found ??= {};
        const place = task.place ?? g.enemyBase();
        for (const enemy of g.enemies) if (!enemy.isBarrier && g.far(enemy, place) <= 22) data.found[enemy.id] = enemy.type;
        const report = () => {
            const kinds = {};
            for (const type of Object.values(data.found)) kinds[type] = (kinds[type] ?? 0) + 1;
            return { count: Object.keys(data.found).length, kinds };
        };
        if (task.phase === "start") {
            g.phase("look");
            g.say("scouting");
            const result = g.system.order(COMMAND_TYPES.SCOUT, { entityIds: g.units.map(({ id }) => id), x: place.x, y: place.y }, g.side);
            if (!result.ok) g.end(result.reason === "no_way_there" ? "no_way" : "seen_all", report());
            return;
        }
        if (g.units.some((entity) => entity.getComponent(CommandComponent).currentCommand === "scout") || g.inPhase < 3) return;
        g.end("seen_all", report());
    },

    feint(g) {
        const { task, data } = g;
        g.keepBack();
        const aim = aimOf(g) ?? nearest(g.known, g.centre);
        if (!aim) {
            g.search();
            return;
        }
        const drawn = g.armedNear(g.centre, 20).filter((enemy) => enemy.isMobile && g.lead.some((entity) => g.far(enemy, at(entity)) <= enemy.range / g.tile + 4));
        data.drawn ??= [];
        for (const { id } of drawn) if (!data.drawn.includes(id)) data.drawn.push(id);
        if (drawn.length > 0 || g.wasHit()) {
            // Give ground in front of them, always a little out of reach
            if (task.phase !== "draw" || g.isThere(data.out, 2)) {
                data.out = g.awayFrom(nearest(drawn, g.centre) ?? aim, 10);
                g.task.phase = "";
                g.phase("draw");
                g.stance(STANCES.RETURN_FIRE);
            }
            g.say("draw", { count: data.drawn.length });
            g.move(data.out, g.fighters);
            return;
        }
        if (task.phase === "draw") {
            if (g.inPhase < 6) return;
            if (g.doneOnce("drew_away", { count: data.drawn.length })) return;
        }
        g.phase("show");
        g.say("show");
        g.stance(STANCES.GUARD);
        const target = g.enemies.filter((enemy) => !enemy.isBarrier && g.far(enemy, aim) <= 8 && canStrike(g, enemy));
        const victim = nearest(target.filter((enemy) => !g.guns.some((gun) => gun.id !== enemy.id && Group.far(gun, enemy) <= gun.r)), g.centre) ?? nearest(target, g.centre);
        if (victim) g.attack(victim.entity);
        else g.move(g.towards(aim, g.centre, Math.max(3, g.reach * 0.9)), g.fighters);
    },

    flank(g) {
        const { task, data } = g;
        g.keepBack();
        const aim = aimOf(g);
        if (!aim) {
            g.end("target_destroyed");
            return;
        }
        if (task.phase === "start") {
            // Two ways round, left and right, then in from behind
            const off = Math.max(1, Group.far(g.centre, aim));
            const [ux, uy] = [(aim.x - g.centre.x) / off, (aim.y - g.centre.y) / off];
            const wide = Math.max(12, g.reach + 8) * g.tile;
            const ways = [1, -1].map((hand) => {
                const points = [[0, 1], [0.8, 0.7]].map(([on, aside]) => g.reachable({ x: aim.x + (ux * on - uy * hand * aside) * wide, y: aim.y + (uy * on + ux * hand * aside) * wide }));
                const kept = points.filter(Boolean);
                return { points: kept, score: kept.filter((point) => g.isCovered(point)).length * 30 + (2 - kept.length) * 50 + (kept[0] ? g.far(kept[0]) : 0) };
            }).sort((a, b) => a.score - b.score);
            data.way = ways[0].points;
            g.phase("round");
        }
        if (task.phase === "round") {
            g.say("going_round");
            g.stance(STANCES.RETURN_FIRE);
            const [next] = data.way;
            if (next && !g.isThere(next, 3, g.fighters) && g.inPhase < 90) {
                g.move(next, g.fighters);
                return;
            }
            data.way.shift();
            if (data.way.length > 0) {
                g.move(data.way[0], g.fighters);
                return;
            }
            data.from = { x: Math.round(g.centre.x), y: Math.round(g.centre.y) };
            g.phase("strike");
        }
        g.say("strike_side");
        g.stance(STANCES.AGGRESSIVE);
        if (task.targetId ? !g.strike(aim) : g.isThere(aim, 3) && !clear(g, aim, 8)) g.end("done");
        else if (!task.targetId && !g.isThere(aim, 3)) g.sweep(aim);
    },

    siege(g) {
        const { data } = g;
        const aim = aimOf(g);
        g.keepBack(10);
        if (!aim) {
            g.end("target_destroyed");
            return;
        }
        const rangeOf = (entity) => combatOf(entity).range / g.tile;
        const long = g.fighters.filter((entity) => rangeOf(entity) >= g.reach * 0.9);
        const front = g.fighters.filter((entity) => !long.includes(entity));
        // The nearest thing that stands in the way comes first, guns before houses
        const marks = [...g.known.filter((entry) => g.far(entry, aim) <= 14), ...(aim.id && !g.known.some(({ id }) => id === aim.id) ? [aim] : [])];
        const victim = marks.map((entry) => ({ ...entry, score: g.far(entry) - (entry.range > 0 ? 6 : 0) })).sort((a, b) => a.score - b.score || a.id - b.id)[0];
        if (!victim) {
            if (g.system.sees(g.side, aim)) g.end("done");
            else g.move(g.towards(aim, g.centre, g.reach), g.fighters);
            return;
        }
        g.say("siege", { type: victim.type });
        g.stance(STANCES.HOLD, long.filter((entity) => !entity.getComponent(MovementComponent).isMoving));
        const raiders = g.armedNear(g.centre, 12).filter(isMobileGun);
        if (raiders.length > 0 && front.length > 0) g.attack(nearest(raiders, g.centre).entity, front);
        else if (front.length > 0) {
            const reach = Math.max(0, ...g.guns.filter((gun) => g.far(gun, victim) <= 3).map(({ r }) => r / g.tile));
            g.stand(g.line(front, g.towards(victim, g.centre, Math.max(reach + 1, g.reach - 2.5)), direction(victim, g.centre)), front);
        }
        const seen = g.enemies.some(({ id }) => id === victim.id);
        const close = long.filter((entity) => g.gapTo(entity, g.world.getEntityById(victim.id) ?? entity) <= rangeOf(entity));
        if (seen && close.length > 0) g.attack(g.world.getEntityById(victim.id), close);
        const far = long.filter((entity) => !close.includes(entity) || !seen);
        if (far.length > 0) g.move(g.towards(victim, g.centre, g.reach - (seen ? 0.5 : 1)), far);
        data.victim = victim.id;
    },

    guard_harvest(g) {
        const work = workOf(g);
        if (work.length === 0) {
            waitAt(g, g.task.home, "no_work");
            return;
        }
        const threat = nearest(g.enemies.filter((enemy) => enemy.combat && work.some((entity) => g.far(enemy, at(entity)) <= 12) && canStrike(g, enemy)), g.centre);
        g.stance(STANCES.GUARD);
        if (threat) {
            g.say("fight", { type: threat.type });
            g.attack(threat.entity);
            return;
        }
        // Beside the work that is nearest to the enemy
        const danger = g.enemyBase();
        const trucks = work.filter((entity) => entity.hasComponent(MovementComponent) || entity.hasComponent("MobileMineComponent"));
        const ward = nearest((trucks.length > 0 ? trucks : work).map(xy), danger);
        g.say("guarding_work");
        if (g.data.post && g.far(g.data.post, ward) <= 7) return;
        g.data.post = { x: ward.x, y: ward.y };
        g.sweep(g.towards(ward, danger, 3), g.units);
    },

    block_way(g) {
        const { task, data } = g;
        if (!data.gap) {
            data.gap = narrowest(g.map, task.place, g.lead[0].getComponent(MovementComponent).movementClass) ?? { ...task.place, way: direction(task.place, g.enemyBase()), width: g.units.length * 2 };
        }
        const { gap } = data;
        const gapBetween = Math.min(3, gap.width / Math.max(1, g.fighters.length));
        const places = g.line(g.fighters, gap, gap.way, gapBetween);
        const standing = g.fighters.filter((entity) => g.far(at(entity), places.get(entity.id)) <= 1.5);
        g.keepBack(4);
        g.say(standing.length === g.fighters.length ? "blocking" : "on_the_way");
        g.stand(places, g.fighters);
        g.stance(STANCES.HOLD, standing);
    },

    rescue(g) {
        const { data } = g;
        const calls = underFire(g).map((entry) => ({ ...entry, ...xy(entry.entity) }));
        g.stance(STANCES.GUARD);
        if (calls.length > 0) {
            // The worst place: most of them under fire together; a place once chosen counts a little more
            const scored = calls.map((call) => ({ ...call, score: calls.filter((other) => g.far(other, call) <= 8).reduce((sum, { by }) => sum + by, 0) * 6 - g.far(call) * 0.5 + (data.call && g.far(data.call, call) <= 8 ? 6 : 0) }));
            const worst = scored.sort((a, b) => b.score - a.score || a.entity.id - b.entity.id)[0];
            data.call = { x: worst.x, y: worst.y, ms: g.now };
            g.phase("rescue");
        }
        if (data.call) {
            g.say("rescue");
            if (clear(g, data.call, 12)) data.call.ms = g.now;
            else if (!g.isThere(data.call, 4)) g.sweep(data.call, g.units);
            else if (g.now - data.call.ms > 5000) {
                data.call = null;
                g.phase("ready");
                g.doneOnce();
            }
            return;
        }
        g.phase("ready");
        waitAt(g, g.task.home, "ready");
    },

    cover_retreat(g) {
        const { task, data } = g;
        const isInDanger = (entity) => g.armedNear(at(entity), 16).length > 0;
        const fresh = ownUnits(g).filter((entity) => entity.hasComponent(CommandComponent) && isInDanger(entity) && entity.getComponent(MovementComponent).isMoving).map(({ id }) => id);
        data.wards = [...new Set([...(data.wards ?? []), ...fresh])].filter((id) => g.world.getEntityById(id)?.active);
        const wards = data.wards.map((id) => g.world.getEntityById(id));
        g.stance(STANCES.GUARD);
        if (wards.length === 0) {
            waitAt(g, task.place ?? g.centre, "ready");
            return;
        }
        const middle = Group.middle(wards.map(at));
        const enemies = g.armedNear(middle, 20);
        const danger = enemies.length > 0 ? Group.middle(enemies) : data.danger ?? g.enemyBase();
        data.danger = { x: danger.x, y: danger.y };
        if (enemies.length === 0 && !wards.some((entity) => entity.getComponent(MovementComponent).isMoving)) {
            data.safeMs ??= g.now;
            g.say("following");
            g.move(g.towards(middle, danger, 3));
            if (g.now - data.safeMs > 6000 && g.isThere(middle, 6)) {
                data.wards = [];
                g.end("all_safe");
            }
            return;
        }
        data.safeMs = null;
        g.say("covering", { count: wards.length });
        const gap = Math.min(5, Math.max(2, g.far(middle, danger) / 2));
        const post = g.towards(middle, danger, gap);
        // Standing and shooting, then a bound back as soon as the others are ahead
        if (!data.post || g.far(data.post, post) > 3) data.post = post;
        g.stand(g.line(g.units, data.post, direction(data.post, danger)));
    },

    fall_back(g) {
        const { task, data } = g;
        const goal = task.place ?? task.home;
        if (g.isThere(goal, 4, g.units)) {
            g.end("is_home");
            return;
        }
        g.stance(STANCES.GUARD);
        const half = (turn) => g.units.filter((entity, i) => i % 2 === turn);
        data.turn ??= 0;
        const [goes, stays] = [half(data.turn), half(1 - data.turn)];
        g.say("falling_back");
        if (g.armedNear(g.centre, 16).length === 0 && !g.wasHit(4)) {
            data.bound = null;
            g.move(goal);
            return;
        }
        const centre = Group.middle((goes.length > 0 ? goes : stays).map(at));
        if (!data.bound) data.bound = g.far(centre, goal) <= 9 ? { ...goal } : g.reachable(g.towards(centre, goal, 8)) ?? { ...goal };
        if (goes.length > 0) g.move(data.bound, goes);
        g.give(stays, `h${data.steps ?? 0}`, COMMAND_TYPES.GUARD, {}, () => false);
        const isThere = goes.length === 0 || g.isThere(data.bound, 2, goes);
        if (isThere || g.now - (data.turnMs ??= g.now) > 9000) {
            Object.assign(data, { turn: 1 - data.turn, turnMs: g.now, steps: (data.steps ?? 0) + 1, bound: null });
        }
    },

    capture(g) {
        const { task } = g;
        const target = g.world.getEntityById(task.targetId);
        if (!target?.active) {
            g.end("target_destroyed");
            return;
        }
        if (sideOf(target) === g.side) {
            g.end("captured", { type: target.getComponent(BuildingComponent)?.buildingType });
            return;
        }
        const engineers = g.units.filter((entity) => Group.isEngineer(entity));
        if (engineers.length === 0) {
            g.end("no_engineers");
            return;
        }
        const place = xy(target);
        const fighters = g.fighters.filter((entity) => !engineers.includes(entity));
        const guards = g.enemies.filter((enemy) => enemy.id !== target.id && enemy.combat && g.far(enemy, place) <= 10);
        const arrived = fighters.length === 0 || g.isThere(place, 7, fighters);
        if (guards.length > 0 || !arrived) {
            g.say("clearing");
            g.phase("clear");
            g.stance(STANCES.RETURN_FIRE, fighters); // or they shoot the building to pieces
            if (fighters.length > 0) {
                const near = guards.filter((enemy) => g.far(enemy) <= 14);
                if (near.length > 0) g.attack(nearest(near, g.centre).entity, fighters);
                else g.move(g.towards(place, g.centre, 5), fighters);
            }
            const wait = g.towards(place, fighters.length > 0 ? g.centre : task.home, 14);
            if (engineers.some((entity) => g.far(at(entity), place) < 11 || g.far(at(entity), wait) > 6)) g.move(wait, engineers);
            return;
        }
        g.phase("take");
        g.say("taking", { type: target.getComponent(BuildingComponent)?.buildingType });
        task.avoids = false;
        g.give(engineers, `c${target.id}`, COMMAND_TYPES.CAPTURE, { targetId: target.id }, (entity) => entity.getComponent(CommandComponent).currentCommand !== "capture" || !entity.getComponent(MovementComponent).isMoving);
    },

    clear_way(g) {
        const { task, data } = g;
        const clearers = g.units.filter((entity) => isMineClearerUnit(entity));
        const mine = clearers.length > 0 ? nearest([...g.system.entities].filter((entity) => isMineEntity(entity) && g.enemies.some(({ id }) => id === entity.id) && g.far(at(entity)) <= 14).map((entity) => ({ id: entity.id, ...xy(entity) })), g.centre) : null;
        if (mine) {
            g.say("clearing_mines");
            g.give(clearers, `n${mine.id}`, COMMAND_TYPES.CLEAR_MINE, { targetId: mine.id }, (entity) => entity.getComponent(CommandComponent).currentCommand !== "clear_mine");
            g.halt(g.fighters.filter((entity) => !clearers.includes(entity)));
            return;
        }
        g.keepBack(5);
        g.stance(STANCES.GUARD);
        if (clear(g, g.centre, 11)) {
            g.say("clearing");
            data.fights = true;
            return;
        }
        g.say("clearing_way");
        if (!g.isThere(task.place, 3, g.fighters)) g.sweep(task.place);
        else g.end("way_clear");
    },

    shadow(g) {
        const { task, data } = g;
        g.stance(STANCES.HOLD_FIRE);
        const army = g.enemies.filter((enemy) => enemy.isMobile && enemy.combat);
        const crowd = (enemy) => army.filter((other) => g.far(other, enemy) <= 8).length;
        const quarry = army.find(({ id }) => id === (task.targetId ?? data.quarry?.id)) ?? [...army].sort((a, b) => crowd(b) - crowd(a) || a.id - b.id)[0];
        if (!quarry) {
            if (data.quarry && g.now - data.quarry.ms < 30000) {
                // On where it was going, a little further every second
                const ahead = Math.min(20, (g.now - data.quarry.ms) / 1000 * 1.5);
                const [ux, uy] = ROUND[HEADINGS.indexOf(data.heading)] ?? [0, 0];
                g.say("lost_sight");
                const spot = { x: data.quarry.x + ux * ahead * g.tile, y: data.quarry.y + uy * ahead * g.tile };
                if (g.far(spot) > data.keep) g.move(g.towards(spot, g.centre, data.keep - 1));
            } else if (data.quarry) g.end("lost_them", { heading: data.heading ?? "unknown" });
            else g.search();
            return;
        }
        const last = data.quarry;
        if (!last || g.far(last.from, quarry) > 2.5) {
            if (last) data.heading = headingOf(last.from, quarry);
            data.quarry = { from: { x: quarry.x, y: quarry.y } };
        }
        Object.assign(data.quarry, { id: quarry.id, x: quarry.x, y: quarry.y, ms: g.now });
        const group = army.filter((other) => g.far(other, quarry) <= 8);
        const close = nearest(group, g.centre);
        const keep = Math.max(...group.map(({ range }) => range)) / g.tile + 3;
        data.keep = keep;
        g.say("shadowing", { count: group.length, heading: data.heading ?? "standing" });
        const gap = g.far(close);
        if (gap < keep - 0.5) g.move(g.awayFrom(close, keep - gap + 3));
        else if (gap > keep + 1.5) g.move(g.towards(close, g.centre, keep));
    },

    air_cover(g) {
        const { task, data } = g;
        const ward = task.targetId ? g.world.getEntityById(task.targetId) : null;
        if (task.targetId && !ward?.active) {
            g.end("ward_lost");
            return;
        }
        const base = g.system.baseOf(g.side).map(at);
        const middle = ward ? xy(ward) : task.place ?? (base.length > 0 ? Group.middle(base) : task.home);
        const guns = g.units.filter((entity) => Group.hitsAir(entity));
        if (guns.length === 0) {
            g.end("no_air_guns");
            return;
        }
        if (!data.middle || g.far(data.middle, middle) > 3) data.middle = { x: middle.x, y: middle.y };
        const spread = guns.length === 1 ? 1.5 : Math.min(7, Math.max(2.5, g.reach * 0.6));
        const places = g.ring(guns, data.middle, spread);
        const standing = guns.filter((entity) => g.far(at(entity), places.get(entity.id)) <= 2);
        g.say(standing.length === guns.length ? "air_watch" : "on_the_way");
        g.stand(places, guns);
        g.stance(STANCES.HOLD, standing); // they shoot at what comes, and chase nobody
        const rest = g.units.filter((entity) => !guns.includes(entity));
        if (rest.length > 0) g.stand(g.ring(rest, data.middle, 2), rest);
    },

    take_ground(g) {
        const { task, data } = g;
        const { place } = task;
        g.keepBack();
        if (task.phase === "start") {
            data.meet = g.far(place) > 16 ? g.reachable(g.towards(place, g.centre, 13)) ?? { ...g.centre } : { ...g.centre };
            g.phase("gather");
        }
        if (task.phase === "gather") {
            g.say("gathering");
            g.move(data.meet, g.fighters);
            if (g.fighters.every((entity) => g.far(at(entity), data.meet) <= 3 + Math.sqrt(g.fighters.length)) || g.inPhase > 60 || g.wasHit()) g.phase("attack");
            return;
        }
        if (task.phase === "attack") {
            g.say("attacking");
            g.stance(STANCES.AGGRESSIVE);
            if (g.far(place) <= 12 && clear(g, place, 10)) return;
            if (!g.isThere(place, 4, g.fighters)) {
                g.sweep(place);
                return;
            }
            if (g.doneOnce("taken")) return;
            g.phase("hold");
        }
        PLAYS.hold_place(g);
    },

    probe(g) {
        const { task, data } = g;
        g.stance(STANCES.RETURN_FIRE);
        if (task.phase === "start") {
            const base = task.place ? { ...task.place, tiles: 4, isKnown: true } : g.enemyBase();
            if (!base.isKnown) {
                if (!g.search()) g.end("nothing_found");
                return;
            }
            data.base = { x: base.x, y: base.y };
            data.out = Math.min(20, base.tiles + 9);
            const corners = ROUND.map(([x, y]) => ({ x: base.x + x * data.out * g.tile, y: base.y + y * data.out * g.tile }));
            const first = corners.indexOf(nearest(corners, g.centre));
            data.order = ROUND.map((_, i) => (first + i) % ROUND.length);
            data.sides = {};
            g.phase("visit");
        }
        const [side] = data.order;
        if (side === undefined) {
            const open = Object.entries(data.sides).filter(([, guns]) => guns >= 0).sort(([a, x], [b, y]) => x - y || (a < b ? -1 : 1))[0];
            const report = { weakest: open?.[0] ?? "unknown", guns: open?.[1] ?? 0, sides: { ...data.sides } };
            g.say("probed", report);
            g.move(task.home);
            if (g.isThere(task.home, 6, g.units) || g.armedNear(g.centre, 14).length === 0) g.end("probed", report);
            return;
        }
        const [ux, uy] = ROUND[side];
        const spot = { x: data.base.x + ux * data.out * g.tile, y: data.base.y + uy * data.out * g.tile };
        const inside = { x: data.base.x + ux * (data.out - 6) * g.tile, y: data.base.y + uy * (data.out - 6) * g.tile };
        const goal = g.reachable(spot);
        const next = (guns) => {
            data.sides[HEADINGS[side]] = guns;
            data.order.shift();
            data.close = false;
            task.phase = "";
            g.phase("visit");
        };
        /** Guns that can hit somebody who comes in from this side. */
        const count = () => g.guns.filter((gun) => Group.far(gun, inside) <= gun.r + 2 * g.tile || Group.far(gun, spot) <= gun.r).length;
        g.say("probing", { side: HEADINGS[side] });
        if (!goal || g.far(goal, spot) > 6) next(-1);
        else if (data.back) { // out of reach again, before the next side
            g.move(data.back);
            if (g.isThere(data.back, 2) || g.inPhase > 12) data.back = null;
        } else if (data.close && g.wasHit()) {
            data.back = { x: goal.x, y: goal.y };
            next(Math.max(1, count()));
            data.fled = (data.fled ?? 0) + 1;
        } else if (data.close) {
            g.move(inside);
            if (g.isThere(inside, 1.5) || g.isCovered(g.centre) || g.inPhase > 30 || g.enemies.some((enemy) => enemy.combat && g.far(enemy) <= enemy.range / g.tile + 1.5)) next(count());
        } else if (g.isThere(goal, 2) || g.inPhase > 45) data.close = true;
        else g.move(goal);
    }
});

function xy(entity) {
    const { x, y } = at(entity);
    return { x, y };
}

function direction(from, to) {
    const off = Math.max(1, Group.far(from, to));
    return [(to.x - from.x) / off, (to.y - from.y) / off];
}
