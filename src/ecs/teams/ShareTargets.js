/**
 * Share targets (U60, docs/gameplay/teams-and-parade.md): each shoots what it is best against, and none too often.
 *
 * About twice a second the team looks at every armed enemy that somebody of them reaches. The one whose end is worth most
 * for the damage that it still takes comes first, and gets the guns that do best against it until their next shots, with those in
 * the air, are enough to destroy it. The rest take the next one. An enemy that does most of the harm gets all of them.
 *
 * It only sets `CombatComponent.target`, which the combat system keeps while it can be hit. Nobody moves for it.
 */

import { CombatComponent, CommandComponent, HealthComponent, TransformComponent, UnitComponent } from "../Component.js";
import { DEFAULT_ACCURACY_RULES, accuracyAt } from "../combat/accuracy.js";
import { isEntityMoving } from "../combat/turretAndFlank.js";
import { canWeaponHitAir, distanceToEdge, halfSize, hitOn, isAirTarget, isInRange } from "../combat/targeting.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { dangerOf } from "./ShieldEachOther.js";

/** `rules.json` has the same numbers under `shareTargets`. */
export const SHARE_DEFAULTS = Object.freeze({ keepSeconds: 2, enoughShare: 1.1, greatShare: 0.6, poorShare: 0.5 });

/** So many enemies at once at most, the nearest first. */
const MOST_ENEMIES = 12;

/** Hills, scouts and rangefinders lengthen a weapon's range by less than this. */
const MOST_BONUS_TILES = 4;

const at = (entity) => entity.getComponent(TransformComponent);
const combatOf = (entity) => entity.getComponent(CombatComponent);
const healthOf = (entity) => entity.getComponent(HealthComponent);

/** Units with the same answer hit alike and are hurt alike. */
const kindOf = (entity) => {
    const unit = entity.getComponent(UnitComponent);
    return unit ? `${unit.unitType},${combatOf(entity)?.damage},${unit.isProne === true},${unit.openTop === true}` : `#${entity.id}`;
};

/**
 * Who shoots at what. Pure, and the same for a team and for a computer player's units.
 *
 * @param {Array<{id, keeps: number|null}>} all the guns; `keeps` is a target that it stays on for now
 * @param {Array<{id, need: number, danger: number, worth?: number}>} targets `need` is the health that is left when all
 *     shots in the air have landed, `danger` what it costs the guns' side a second, `worth` what the enemy loses with
 *     each point of its health
 * @param {(gun, target) => number} shotOf what one shot is likely to do, 0 when it can't reach it or hurt it
 * @param {(gun, target) => boolean} [canFire] the dear part of the question, asked only about those that may be chosen
 * @returns {Map<number, number>} the target's id for each gun that has something to shoot at
 */
export function shareOut(all, targets, shotOf, { enoughShare, greatShare, poorShare } = SHARE_DEFAULTS, canFire = () => true) {
    const picks = new Map();
    const left = new Map(targets.map((target) => [target.id, target.need * enoughShare]));
    const take = (gun, target, shot) => {
        picks.set(gun.id, target.id);
        left.set(target.id, left.get(target.id) - shot);
    };
    const guns = all.filter((gun) => {
        const target = gun.keeps === null ? null : targets.find(({ id }) => id === gun.keeps);
        const shot = target && left.get(target.id) > 0 ? shotOf(gun, target) : 0;
        if (shot <= 0) return true; // who can't fire at it any more has another target by now
        take(gun, target, shot);
        return false;
    });
    if (guns.length === 0) return picks;
    const shots = guns.map((gun) => targets.map((target) => shotOf(gun, target)));
    const asked = shots.map(() => []);
    const can = (i, k) => {
        if (shots[i][k] > 0 && !(asked[i][k] ??= canFire(guns[i], targets[k]))) shots[i][k] = 0;
        return shots[i][k] > 0;
    };
    const most = shots.map((row, i) => {
        for (;;) {
            const best = Math.max(0, ...row);
            if (best <= 0 || can(i, row.indexOf(best))) return best;
        }
    });
    const danger = targets.reduce((sum, target) => sum + target.danger, 0);
    // What the enemy loses for each point of damage, and we no longer do
    const order = targets.map((target, k) => ({ target, k, isGreat: target.danger > danger * greatShare, rank: (target.danger * (target.worth ?? 1)) / Math.max(1, target.need) }))
        .sort((a, b) => Number(b.isGreat) - Number(a.isGreat) || b.rank - a.rank || a.target.id - b.target.id);
    // Those who do well against it first; whoever does much better elsewhere waits for that
    for (const least of [poorShare, 0]) {
        for (const { target, k, isGreat } of order) {
            if (left.get(target.id) <= 0) continue;
            const free = guns.map((gun, i) => i).filter((i) => !picks.has(guns[i].id) && shots[i][k] > 0 && (isGreat || shots[i][k] >= most[i] * least));
            free.sort((a, b) => shots[b][k] / most[b] - shots[a][k] / most[a] || shots[b][k] - shots[a][k] || guns[a].id - guns[b].id);
            for (const i of free) {
                if (left.get(target.id) <= 0) break;
                if (can(i, k)) take(guns[i], target, shots[i][k]);
            }
        }
    }
    const lacks = (k) => left.get(targets[k].id) / Math.max(1, targets[k].need);
    // More guns than needed: each goes on with what it does best, the one that lacks most first
    guns.forEach((gun, i) => {
        if (picks.has(gun.id) || most[i] <= 0) return;
        let best = -1;
        for (let k = 0; k < targets.length; k++) {
            if (shots[i][k] > 0 && (best < 0 || lacks(k) > lacks(best)) && can(i, k)) best = k;
        }
        take(gun, targets[best], shots[i][best]);
    });
    return picks;
}

export class ShareTargets {
    /** `eyes` finds the armed enemies, as for shielding each other. */
    constructor(world, { eyes, tileMap = null, combatRules = null, rules = null } = {}) {
        this.id = "targets";
        this.world = world;
        this.eyes = eyes;
        this.tileMap = tileMap;
        this.systems = {};
        this.known = new Map();
        this.accuracy = { ...DEFAULT_ACCURACY_RULES, ...combatRules };
        this.rules = { ...SHARE_DEFAULTS, ...rules };
    }

    get tileSize() {
        return this.tileMap?.tileSize ?? this.world.tileMap?.tileSize ?? DEFAULT_TILE_SIZE;
    }

    /** The combat system's answer: whether it is in range and nothing stands in the way. */
    canFireAt(gun, enemy) {
        return isInRange(gun, enemy, this.tileMap) && (this.systemWith("canFireAt")?.canFireAt(gun, enemy) ?? true);
    }

    /** A system of the match that has this method. They are made after the team behaviours. */
    systemWith(method) {
        return (this.systems[method] ??= this.world.systems.find((system) => typeof system[method] === "function") ?? null);
    }

    /** What is the same for all units of a kind is worked out once each time that a team acts. */
    once(key, make) {
        if (!this.known.has(key)) this.known.set(key, make());
        return this.known.get(key);
    }

    look(group) {
        const guns = group.members.filter((entity) => combatOf(entity)?.damage > 0 && !(canWeaponHitAir(combatOf(entity)) && isAirTarget(combatOf(entity).target)));
        if (guns.length < 2) return null;
        const reach = Math.max(...guns.map((entity) => combatOf(entity).range));
        const list = [];
        for (const enemy of this.eyes.enemiesNear(group, guns, { reach, most: MOST_ENEMIES })) {
            if (!healthOf(enemy) || healthOf(enemy).isDead) continue;
            const { x, y } = at(enemy);
            const size = { x, y, ...halfSize(enemy) };
            if (!guns.some((gun) => this.mayReach(gun, size) && isInRange(gun, enemy, this.tileMap))) continue;
            list.push(enemy);
        }
        return list.length > 0 ? { enemies: list.map(({ id }) => id), list, guns } : null;
    }

    act(group, { enemies, list, guns }) {
        const { now, notes } = group;
        this.known.clear();
        const seen = list.filter(({ id }) => enemies.includes(id));
        const chosen = this.chosenByPlayer(guns, list); // an order is heard by all, whoever has noticed the enemy
        const since = notes.since ?? {};
        const inAir = this.inTheAir(seen);
        const targets = seen.map((enemy, index) => ({
            id: enemy.id, index, enemy, kind: kindOf(enemy), x: at(enemy).x, y: at(enemy).y, ...halfSize(enemy), isMoving: isEntityMoving(enemy, this.accuracy.movingSpeedThresholdPx),
            need: Math.max(0, healthOf(enemy).currentHealth - inAir.get(enemy.id)),
            danger: this.once(kindOf(enemy), () => dangerOf(enemy, group.members)) + 1e-3, worth: (enemy.getComponent(UnitComponent)?.cost || 1) / healthOf(enemy).maxHealth
        }));
        // What a gun of each kind does to each of them
        const hitsOf = (gun) => this.once(`${kindOf(gun)}>`, () => {
            const hits = new Map();
            return targets.map((target) => hits.get(target.kind) ?? hits.set(target.kind, hitOn(combatOf(gun), target.enemy, 1, gun)).get(target.kind));
        });
        const free = guns.filter((gun) => !(gun.getComponent(CommandComponent)?.commandTarget?.targetId)).map((gun) => {
            const target = combatOf(gun).target;
            const own = since[gun.id];
            return { id: gun.id, gun, hits: hitsOf(gun), combat: combatOf(gun), x: at(gun).x, y: at(gun).y, keeps: target?.active && own?.[0] === target.id && now - own[1] < this.rules.keepSeconds * 1000 ? target.id : null };
        });
        const shotOf = (one, target) => this.shot(one, target);
        const canFire = ({ gun }, { enemy }) => this.canFireAt(gun, enemy);
        const picks = new Map();
        const open = free.filter((one) => {
            if (!chosen || hitOn(one.combat, chosen, 1, one.gun) <= 0 || !this.canFireAt(one.gun, chosen)) return true;
            picks.set(one.id, chosen.id);
            return false;
        });
        for (const [id, target] of shareOut(open, targets, shotOf, this.rules, canFire)) picks.set(id, target);
        notes.since = {};
        for (const { gun, keeps } of free) {
            const id = picks.get(gun.id);
            if (id === undefined) continue;
            notes.since[gun.id] = keeps === id ? since[gun.id] : [id, now];
            combatOf(gun).target = id === chosen?.id ? chosen : seen.find((enemy) => enemy.id === id);
        }
    }

    end() {} // everybody goes on with the target that they have

    /** What the player sent some of them against is everybody's. */
    chosenByPlayer(guns, seen) {
        for (const gun of guns) {
            const orders = gun.getComponent(CommandComponent);
            const id = orders?.currentCommand === "attack" ? orders.commandTarget?.targetId : null;
            const enemy = id && seen.find((one) => one.id === id);
            if (enemy) return enemy;
        }
        return null;
    }

    /** What the side's shots that are still in the air will do to each of them, whether they hit or not. */
    inTheAir(seen) {
        const sum = new Map(seen.map(({ id }) => [id, 0]));
        for (const shot of this.systemWith("getActiveProjectiles")?.getActiveProjectiles() ?? []) {
            if (!sum.has(shot.targetId) || !shot.attacker?.active || shot.attacker.id !== shot.attackerId || shot.target?.id !== shot.targetId) continue;
            sum.set(shot.targetId, sum.get(shot.targetId) + hitOn(combatOf(shot.attacker), shot.target, 1, shot.attacker) * shot.damageScale);
        }
        return sum;
    }

    mayReach(gun, place) {
        return distanceToEdge(at(gun).x, at(gun).y, place) <= combatOf(gun).range + MOST_BONUS_TILES * this.tileSize;
    }

    /** What a shot is likely to do from here, 0 when it is too far or useless. */
    shot(one, target) {
        const { combat } = one;
        const hit = one.hits[target.index];
        if (hit <= 0) return 0;
        const distancePx = distanceToEdge(one.x, one.y, target);
        if (distancePx > combat.range + MOST_BONUS_TILES * this.tileSize) return 0;
        return hit * accuracyAt(distancePx, { combat, tileSize: this.tileSize, rules: this.accuracy }) * (target.isMoving ? this.accuracy.targetMoveAccuracy : 1);
    }
}
