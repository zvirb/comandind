/** A group while it thinks (LC01): who is in it, what it knows, and the orders that `plays.js` is written with. */

import { CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent } from "../../Component.js";
import { COMMAND_TYPES } from "../../../core/CommandSystem.js";
import { isEngineerEntity } from "../../../game/winConditions.js";
import { STANCES } from "../../combat/stances.js";
import { canReach, canWeaponHitAir, distanceToEdge, halfSize } from "../../combat/targeting.js";
import { BOLDNESS } from "./taskList.js";

/** An order that came to nothing is given again after this long. */
const AGAIN_MS = 5000;
/** Eight directions round a circle as [x, y], clockwise from the east. */
export const ROUND = [0, 45, 90, 135, 180, 225, 270, 315].map((angle) => [Math.cos, Math.sin].map((of) => Math.round(of(angle * Math.PI / 180) * 4096) / 4096));
/** Turns to the left and right, as [cosine, sine], the smallest first. */
const TURNS = [0, 30, -30, 60, -60, 90, -90, 125, -125].map((angle) => [Math.cos, Math.sin].map((of) => Math.round(of(angle * Math.PI / 180) * 4096) / 4096));
/** So far from a wanted place somebody looks for ground that they can reach. */
const SNAP_TILES = 10;
/** Unknown ground is looked at in squares of this size. */
const LOOK_TILES = 12;

const at = (entity) => entity.getComponent(TransformComponent);

export class Group {
    constructor(system, task, units, now) {
        Object.assign(this, { system, task, units, now, world: system.world, map: system.map, tile: system.map.tileSize, side: task.side, data: task.data });
        this.bold = BOLDNESS[task.bold];
        this.fighters = units.filter((entity) => entity.getComponent(CombatComponent)?.damage > 0);
        this.others = units.filter((entity) => !this.fighters.includes(entity));
        this.lead = this.fighters.length > 0 ? this.fighters : units;
        this.centre = Group.middle(this.lead.map(at));
    }

    static far(a, b) {
        return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
    }

    static middle(places) {
        const sum = places.reduce((all, { x, y }) => ({ x: all.x + x, y: all.y + y }), { x: 0, y: 0 });
        return { x: sum.x / Math.max(1, places.length), y: sum.y / Math.max(1, places.length) };
    }

    static isEngineer(entity) {
        return isEngineerEntity(entity);
    }

    static hitsAir(entity) {
        const combat = entity.getComponent(CombatComponent);
        return combat?.damage > 0 && canWeaponHitAir(combat);
    }

    // ------------------------------------------------------------ state

    get health() {
        return this.task.ids.reduce((sum, id) => sum + (this.world.getEntityById(id)?.getComponent(HealthComponent)?.currentHealth ?? 0), 0);
    }

    /** Share of its health at the start that is left. Units that the player took back don't count as lost. */
    get share() {
        return this.health / Math.max(1, this.task.healthAtStart);
    }

    get inPhase() {
        return (this.now - this.task.phaseMs) / 1000;
    }

    /** Begin the next part of the play. */
    phase(name) {
        if (this.task.phase === name) return;
        Object.assign(this.task, { phase: name, phaseMs: this.now });
    }

    /** One line for the player: a key in groupTasks.json with what goes into it. */
    say(key, values = null) {
        Object.assign(this.task, { say: key, sayWith: values });
    }

    end(result, values = null) {
        this.task.sayWith = values;
        this.system.end(this.task, result, this);
    }

    /** One go is over: that was all, or there is another. */
    doneOnce(result = "done", values = null) {
        if (this.task.until !== "once") return false;
        this.end(result, values);
        return true;
    }

    // ------------------------------------------------------------ what it knows

    get enemies() {
        return this.system.sightOf(this.side);
    }

    get guns() {
        return this.system.gunsOf(this.side);
    }

    /** Known enemy buildings, without those that somebody can see are gone. */
    get known() {
        return this.system.knownBuildings(this.side).filter((entry) => !this.system.sees(this.side, entry) || this.enemies.some(({ id }) => id === entry.id));
    }

    far(a, b = this.centre) {
        return Group.far(a, b) / this.tile;
    }

    /** Armed enemies in sight round a place that could hurt this group. */
    armedNear(place, tiles) {
        return this.enemies.filter((enemy) => enemy.combat && this.far(enemy, place) <= tiles && this.lead.some((entity) => canReach(enemy.combat, entity)));
    }

    /** How strong this group is against some enemies: 1 is a fair fight. */
    odds(enemies) {
        if (enemies.length === 0) return Infinity;
        const power = (list) => list.reduce((sum, { dps }) => sum + dps, 0) * list.reduce((sum, { health }) => sum + health, 0);
        const own = this.fighters.map((entity) => {
            const combat = entity.getComponent(CombatComponent);
            return { dps: combat.damage * combat.attackSpeed, health: entity.getComponent(HealthComponent)?.currentHealth ?? 0 };
        });
        return power(own) / Math.max(1, power(enemies));
    }

    isTooMuch(enemies) {
        return this.odds(enemies) < this.bold.odds;
    }

    isCovered(place) {
        return this.guns.some((gun) => Group.far(gun, place) <= gun.r);
    }

    /** Somebody of the group was hit within the last seconds. */
    wasHit(seconds = 2) {
        return this.units.some((entity) => {
            const combat = entity.getComponent(CombatComponent);
            return Boolean(combat?.lastAttackerId) && this.now - combat.lastAttackedAtMs < seconds * 1000;
        });
    }

    get reach() {
        return Math.max(0, ...this.fighters.map((entity) => entity.getComponent(CombatComponent).range)) / this.tile;
    }

    /** Tiles from a unit to the edge of something. */
    gapTo(entity, target) {
        const here = at(entity);
        return distanceToEdge(here.x, here.y, { ...at(target), x: at(target).x, y: at(target).y, ...halfSize(target) }) / this.tile;
    }

    /** Where the enemy is, as far as the side knows: its buildings, else the other end of the map from one's own. */
    enemyBase() {
        const known = this.known.filter(({ type }) => !/pylon|rail|pipe|cable/.test(type));
        if (known.length > 0) return { ...Group.middle(known), isKnown: true, tiles: Math.max(...known.map((entry) => this.far(entry, Group.middle(known)))) };
        const { width, height } = this.map;
        const { home } = this.task;
        return { x: width * this.tile - home.x, y: height * this.tile - home.y, isKnown: false, tiles: 8 };
    }

    // ------------------------------------------------------------ places

    /** The nearest place to this one that a unit can get to, or null. */
    reachable(place, entity = this.lead[0]) {
        const nav = this.world.pathfindingSystem?.nav;
        if (!nav) return place;
        const { movementClass, navWidth } = entity.getComponent(MovementComponent);
        const layer = nav.layer(movementClass, navWidth);
        const anchor = (pixels) => Math.round(pixels / this.tile - navWidth / 2);
        const from = layer.nearestFit(anchor(at(entity).x), anchor(at(entity).y));
        if (from < 0) return null;
        const [tx, ty] = [anchor(place.x), anchor(place.y)];
        const found = layer.nearestFit(tx, ty, layer.componentOf(from), SNAP_TILES);
        if (found < 0) return null;
        const [x, y] = [found % layer.mapWidth, Math.floor(found / layer.mapWidth)];
        return x === tx && y === ty ? { x: place.x, y: place.y } : { x: (x + navWidth / 2) * this.tile, y: (y + navWidth / 2) * this.tile };
    }

    /** A place `tiles` from `from`, in the direction of `to`. */
    towards(from, to, tiles) {
        const off = Group.far(from, to);
        if (off < 1) return { x: from.x, y: from.y };
        return { x: from.x + (to.x - from.x) / off * tiles * this.tile, y: from.y + (to.y - from.y) / off * tiles * this.tile };
    }

    /** A place away from danger: straight away from it or a little to the side, out of reach of every known gun. */
    awayFrom(danger, tiles) {
        const off = Math.max(1, Group.far(this.centre, danger));
        // Somewhat towards home, so that raids don't drive a group into a corner
        const pull = this.towards(this.centre, this.task.home, 1);
        let [ux, uy] = [(this.centre.x - danger.x) / off + (pull.x - this.centre.x) / this.tile * 0.6, (this.centre.y - danger.y) / off + (pull.y - this.centre.y) / this.tile * 0.6];
        const size = Math.max(0.01, Math.sqrt(ux * ux + uy * uy));
        [ux, uy] = [ux / size, uy / size];
        for (const share of [1, 0.65]) {
            for (const [c, s] of TURNS) {
                const spot = this.reachable({ x: this.centre.x + (ux * c - uy * s) * tiles * share * this.tile, y: this.centre.y + (ux * s + uy * c) * tiles * share * this.tile });
                if (spot && !this.isCovered(spot) && Group.far(spot, danger) > off) return spot;
            }
        }
        return this.reachable(this.task.home) ?? this.task.home;
    }

    /** Places side by side across a direction, one for each unit. */
    line(units, middle, [ux, uy], gap = 1.6) {
        return new Map(units.map((entity, i) => {
            const aside = (i - (units.length - 1) / 2) * gap * this.tile;
            return [entity.id, this.reachable({ x: middle.x - uy * aside, y: middle.y + ux * aside }, entity) ?? middle];
        }));
    }

    /** Places in a ring, the first towards the danger. */
    ring(units, middle, tiles, danger = this.enemyBase()) {
        const off = Math.max(1, Group.far(middle, danger));
        const [ux, uy] = [(danger.x - middle.x) / off, (danger.y - middle.y) / off];
        return new Map(units.map((entity, i) => {
            const turn = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (2 * Math.PI / Math.max(3, units.length));
            const [c, s] = [Math.cos, Math.sin].map((of) => Math.round(of(turn) * 4096) / 4096);
            return [entity.id, this.reachable({ x: middle.x + (ux * c - uy * s) * tiles * this.tile, y: middle.y + (ux * s + uy * c) * tiles * this.tile }, entity) ?? middle];
        }));
    }

    isThere(place, tiles = 4, units = this.lead) {
        const near = units.filter((entity) => this.far(at(entity), place) <= tiles + Math.sqrt(units.length)).length;
        return near >= Math.ceil(units.length * 0.7);
    }

    // ------------------------------------------------------------ orders

    /** Whoever hasn't got this order yet gets it, and whoever it came to nothing for gets it again. */
    give(units, key, type, payload, isStuck) {
        const { orders } = this.task;
        const due = units.filter((entity) => {
            const last = orders[entity.id];
            return !last || last.key !== key || (this.now - last.atMs >= AGAIN_MS && isStuck(entity));
        });
        if (due.length === 0) return;
        this.system.order(type, { ...payload, entityIds: due.map(({ id }) => id) }, this.side);
        for (const { id } of due) orders[id] = { key, atMs: this.now };
    }

    key(letter, { x, y }) {
        return `${letter}${Math.round(x / this.tile)}:${Math.round(y / this.tile)}`;
    }

    stance(stance, units = this.fighters) {
        for (const entity of units) this.system.setStance(this.task, entity, stance);
    }

    /** Drive there without a fight, round every known gun. */
    move(place, units = this.units) {
        const goal = this.reachable(place, units[0]) ?? place;
        this.task.avoids = true;
        this.give(units, this.key("m", goal), COMMAND_TYPES.MOVE, { x: goal.x, y: goal.y },
            (entity) => !entity.getComponent(MovementComponent).isMoving && this.far(at(entity), goal) > 4 + Math.sqrt(units.length));
    }

    /** Each to a place of its own, as in `line` and `ring`. */
    stand(places, units = this.units) {
        for (const entity of units) {
            const place = places.get(entity.id);
            if (place) this.give([entity], this.key("g", place), COMMAND_TYPES.GUARD, { x: place.x, y: place.y }, () => !entity.getComponent(MovementComponent).isMoving && !entity.getComponent(CombatComponent)?.target && this.far(at(entity), place) > 2.5);
        }
    }

    /** Drive there and fight what shows up on the way. */
    sweep(place, units = this.fighters) {
        const goal = this.reachable(place, units[0]) ?? place;
        this.task.avoids = false;
        this.give(units, this.key("a", goal), COMMAND_TYPES.ATTACK, { x: goal.x, y: goal.y },
            (entity) => !entity.getComponent(MovementComponent).isMoving && !entity.getComponent(CombatComponent).target && this.far(at(entity), goal) > 4 + Math.sqrt(units.length));
    }

    /** Attack one enemy. Who can't hit it comes along. */
    attack(target, units = this.fighters) {
        this.task.avoids = false;
        const able = units.filter((entity) => canReach(entity.getComponent(CombatComponent), target));
        const rest = units.filter((entity) => !able.includes(entity));
        this.give(able, `t${target.id}`, COMMAND_TYPES.ATTACK, { targetId: target.id }, (entity) => entity.getComponent(CommandComponent).currentCommand !== "attack");
        if (rest.length > 0) this.sweep(this.towards(at(target), this.centre, 3), rest);
    }

    /** Attack something known: by sight, or drive to where it was. False when it is gone. */
    strike({ id, x, y }, units = this.fighters) {
        const target = this.world.getEntityById(id);
        const seen = this.enemies.find((enemy) => enemy.id === id);
        if (seen) {
            this.attack(target, units);
            return true;
        }
        if (this.system.sees(this.side, { x, y })) return false; // it isn't there
        this.sweep({ x, y }, units);
        return true;
    }

    /** Stop shooting and stay where they are. */
    halt(units = this.units) {
        this.give(units, `s${Math.round(this.task.phaseMs)}`, COMMAND_TYPES.STOP, {}, () => false);
    }

    /** Those without a gun stay behind the others. */
    keepBack(tiles = 7) {
        if (this.others.length === 0 || this.fighters.length === 0) return;
        const spot = this.towards(this.centre, this.task.home, tiles);
        if (this.others.some((entity) => this.far(at(entity), this.centre) > tiles + 5 || (this.armedNear(at(entity), 8).length > 0))) this.move(spot, this.others);
    }

    /** Too many are lost: they go home, and that is the end of it. */
    goHome() {
        this.say("home");
        this.stance(STANCES.RETURN_FIRE);
        this.move(this.task.home);
        if (this.isThere(this.task.home, 6, this.units) || this.inPhase > 120) this.end("too_many_lost");
    }

    /** Nothing is known: look where nobody has been, near the enemy's side of the map first. True while there is a place to look. */
    search(goal = this.task.place ?? this.enemyBase()) {
        this.say("search");
        const { look } = this.data;
        if (look && !this.isThere(look, 3) && this.now - look.sinceMs < 90000 && (!look.isNew || !this.hasExplored(look))) {
            this.move(look);
            return true;
        }
        const { width, height } = this.map;
        let best = null;
        for (let ty = LOOK_TILES / 2; ty < height; ty += LOOK_TILES) {
            for (let tx = LOOK_TILES / 2; tx < width; tx += LOOK_TILES) {
                const spot = { x: (tx + 0.5) * this.tile, y: (ty + 0.5) * this.tile };
                if (look && Group.far(look, spot) < this.tile) continue;
                const isNew = !this.hasExplored(spot);
                const ago = isNew ? 0 : Math.min(600, this.world.scoutSystem?.agoOf(this.side, tx, ty) ?? 0);
                const score = this.far(spot, goal) + this.far(spot) * 0.5 + (isNew ? 0 : 1000 - ago) + (this.isCovered(spot) ? 200 : 0);
                if (best && score >= best.score) continue;
                const place = this.reachable(spot);
                if (place) best = { ...place, score, isNew };
            }
        }
        if (!best) return false;
        this.data.look = { x: best.x, y: best.y, isNew: best.isNew, sinceMs: this.now };
        this.move(best);
        return true;
    }

    hasExplored({ x, y }) {
        return this.world.hasExploredTile?.(this.side, Math.floor(x / this.tile), Math.floor(y / this.tile)) ?? true;
    }
}
