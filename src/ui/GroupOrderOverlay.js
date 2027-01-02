/**
 * The places of an order while they are laid, the ways of picked units with a flag at each place (U84), the way of a selected convoy, the area of selected scouts, and the enemies that scouts of the player's side have
 * found (U50, docs/gameplay/teams-and-parade.md). Everything comes from `match.convoys` and `match.scouting`.
 */

import { sayOf } from "./groupTaskWords.js";
import * as PIXI from "pixi.js";
import { MovementComponent, TransformComponent } from "../ecs/Component.js";
import { placesBefore, waysOf } from "../ecs/orders/places.js";
import { SQUARE } from "../ecs/orders/ScoutSystem.js";
import { sideOf } from "../ecs/combat/targeting.js";
import { PIXI_COLORS, pixiTextStyle } from "../theme/pixi.js";
import { cutLine } from "./FuelRangeOverlay.js";

const token = (name) => PIXI_COLORS[name].color;
const MOVE = "signal-move";
const ENEMY = "signal-attack";
const COLORS = { move: MOVE, attack: ENEMY, guard: "signal-ally" };
const DASH = [10, 8];
const ROUND_POINTS = 64;

/** The rest of the way that a unit drives now, from where it is. */
function wayOf(entity, interpolation) {
    const { x, y } = entity.getComponent(TransformComponent).getInterpolated(interpolation);
    const movement = entity.getComponent(MovementComponent);
    const points = [[x, y]];
    if (!movement.isMoving) return points;
    for (const point of movement.path.slice(movement.pathIndex)) points.push([point.x, point.y]);
    points.push([movement.targetX, movement.targetY]);
    return points;
}

const pairsOf = (points) => points.slice(1).map((point, i) => [...points[i], ...point]);

/** The same lines in dashes. */
export function dashed(lines, on, off) {
    return lines.flatMap(([x1, y1, x2, y2]) => {
        const size = Math.hypot(x2 - x1, y2 - y1) || 1;
        const at = (d) => [x1 + ((x2 - x1) * d) / size, y1 + ((y2 - y1) * d) / size];
        return Array.from({ length: Math.ceil(size / (on + off)) }, (_, i) => [...at(i * (on + off)), ...at(Math.min(size, i * (on + off) + on))]);
    });
}

/** What a convoy still drives: the line that it is on, those that follow, and its places with their numbers. */
export function convoyLines(convoy, leader, interpolation = 1) {
    const { places, index, isLoop } = convoy;
    const next = places[index];
    const now = wayOf(leader, interpolation);
    if (next) now.push([next.x, next.y]);
    const later = [];
    const rest = isLoop ? [...places.slice(index), ...places.slice(0, index), next] : places.slice(index);
    for (let i = 1; i < rest.length; i++) later.push([rest[i - 1].x, rest[i - 1].y, rest[i].x, rest[i].y]);
    const first = isLoop ? 0 : Math.max(1, index);
    const marks = places.slice(first).map(({ x, y }, i) => ({ x, y, label: String(first + i + (isLoop ? 1 : 0)) }));
    return { now: pairsOf(now), later, marks };
}

/** The outline of the area that scouts look at, as points. */
export function areaOutline({ box, round }, tileSize) {
    if (round) {
        return Array.from({ length: ROUND_POINTS }, (_, i) => {
            const angle = (i / ROUND_POINTS) * Math.PI * 2;
            return [(round.x + Math.cos(angle) * round.r) * tileSize, (round.y + Math.sin(angle) * round.r) * tileSize];
        });
    }
    const [left, top, right, bottom] = [box.x0, box.y0, box.x1 + 1, box.y1 + 1].map((tiles) => tiles * tileSize);
    return [[left, top], [right, top], [right, bottom], [left, bottom]];
}

export class GroupOrderOverlay {
    constructor(application, { world, match, selection, playerId, places = null, unitDefs = null, buildingDefs = null }) {
        Object.assign(this, { world, match, selection, playerId, places, unitDefs, buildingDefs });
        this.container = new PIXI.Container();
        this.container.label = "group-orders";
        this.graphics = new PIXI.Graphics();
        this.container.addChild(this.graphics);
        this.texts = [];
        this.used = 0;
        application.addToLayer(this.container, "ui"); // above the fog: scouts go where nobody has been
    }

    /** The convoys and scouting parties of what is selected. */
    selected() {
        const convoys = new Set();
        const parties = new Set();
        for (const entity of this.selection.selectedEntities) {
            if (!entity?.active) continue;
            const convoy = this.world.convoySystem?.convoyOf(entity);
            const party = this.world.scoutSystem?.partyOf(entity);
            if (convoy?.side === this.playerId) convoys.add(convoy);
            if (party?.side === this.playerId) parties.add(party);
        }
        return { convoys: [...convoys], parties: [...parties] };
    }

    /** The commands that picked groups carry out by themselves (LC06). */
    groupTasks() {
        const tasks = new Set(this.ownPicked().map((entity) => this.world.groupTaskSystem?.taskOf(entity)).filter(Boolean));
        return [...tasks];
    }

    /** Enemies that scouts saw a while ago. Those in sight are drawn as they are. */
    finds() {
        return (this.match.scouting?.finds?.[this.playerId] ?? []).filter(({ id }) => {
            const entity = this.world.getEntityById(id);
            return !entity?.active || !(this.world.canSeeEntity?.(this.playerId, entity) ?? true);
        });
    }

    nameOf(type) {
        const of = (defs) => (defs?.get ? defs.get(type) : defs?.[type])?.name;
        return of(this.unitDefs) ?? of(this.buildingDefs) ?? "Enemy";
    }

    render(interpolation = 1, zoom = 1) {
        const g = this.graphics;
        g.clear();
        this.used = 0;
        const { convoys, parties } = this.selected();
        const flags = [];
        for (const convoy of convoys) this.drawConvoy(convoy, interpolation, zoom, flags);
        for (const way of waysOf(this.ownPicked(), this.world)) this.drawWay(way, zoom, flags);
        if (this.places) {
            this.places.flags = flags;
            if (this.places.laying) this.drawLaying(this.places.laying, interpolation, zoom);
        }
        for (const task of this.groupTasks()) this.drawTask(task, zoom);
        for (const party of parties) this.drawParty(party, interpolation, zoom);
        for (const find of this.finds()) this.drawFind(find, zoom);
        for (const text of this.texts.slice(this.used)) text.visible = false;
    }

    lines(pieces, zoom, { color = token(MOVE), width = 2.5, alpha = 0.95 } = {}) {
        if (pieces.length === 0) return;
        const g = this.graphics;
        for (const line of [{ width: (width + 2.5) / zoom, color: token("color-void"), alpha: 0.5 }, { width: width / zoom, color, alpha }]) {
            for (const [x1, y1, x2, y2] of pieces) g.moveTo(x1, y1).lineTo(x2, y2);
            g.stroke({ ...line, cap: "round" });
        }
    }

    write(label, x, y, zoom, color = token("signal-select")) {
        let text = this.texts[this.used];
        if (!text) {
            text = new PIXI.Text({ text: "", style: { ...pixiTextStyle("font-caption"), align: "center" } });
            text.anchor?.set?.(0.5);
            this.texts.push(text);
            this.container.addChild(text);
        }
        this.used++;
        if (text.text !== label) text.text = label;
        if (text.style.fill !== color) text.style.fill = color;
        text.scale.set(1 / zoom);
        text.position.set(x, y);
        text.visible = true;
    }

    ownPicked() {
        return [...this.selection.selectedEntities].filter((entity) => entity?.active && sideOf(entity) === this.playerId);
    }

    /** A numbered flag on its place. */
    flag({ x, y }, label, zoom, color, { isHeld = false } = {}) {
        const u = 1 / zoom;
        const up = y - 28 * u;
        for (const line of [{ width: 5 * u, color: token("color-void") }, { width: 2.5 * u, color: token(color) }]) {
            this.graphics.ellipse(x, y, 6 * u, 3.5 * u).moveTo(x, y).lineTo(x, up).stroke(line);
        }
        this.graphics.poly([x, up, x + 24 * u, up, x + 19 * u, up + 9 * u, x + 24 * u, up + 18 * u, x, up + 18 * u])
            .fill({ color: token("color-void"), alpha: 0.9 }).stroke({ width: (isHeld ? 3 : 1.75) * u, color: token(isHeld ? "signal-select" : color) });
        this.write(String(label), x + 10 * u, up + 9 * u, zoom);
    }

    /** Where a place is now: a flag that the player drags goes with the mouse. */
    shown(place, ids) {
        const held = this.places?.held;
        const isHeld = Boolean(held) && held.flag.fromEnd === place.fromEnd && held.flag.ids[0] === ids[0];
        return isHeld ? { x: held.x, y: held.y, isHeld } : { x: place.x, y: place.y, isHeld };
    }

    drawWay({ kind, from, next, places, isRound, isPatrol, ids }, zoom, flags) {
        const color = COLORS[kind];
        const at = places.map((place) => this.shown(place, ids));
        const path = at.map(({ x, y }) => [x, y]);
        if (isPatrol) {
            this.lines(dashed(pairsOf(isRound ? [...path, path[0]] : path), DASH[0] / zoom, DASH[1] / zoom), zoom, { color: token(color), alpha: 0.8 });
            this.lines([[from.x, from.y, ...path[next]]], zoom, { color: token(color) });
        } else {
            const [now, ...later] = pairsOf([[from.x, from.y], ...path]);
            this.lines([now], zoom, { color: token(color) });
            this.lines(dashed(later, DASH[0] / zoom, DASH[1] / zoom), zoom, { color: token(color), alpha: 0.8 });
        }
        places.forEach((place, i) => {
            if (place.canMove) flags.push({ x: place.x, y: place.y, fromEnd: place.fromEnd, ids });
            this.flag(at[i], i + 1, zoom, color, at[i]);
        });
    }

    /** The places so far. Nobody drives there yet, so the line is dashed from the start. */
    drawLaying({ kind, entityIds, places, canClose }, interpolation, zoom) {
        const units = entityIds.map((id) => this.world.getEntityById(id)).filter((entity) => entity?.active);
        if (units.length === 0 || places.length === 0) return;
        const from = units.map((entity) => entity.getComponent(TransformComponent).getInterpolated(interpolation))
            .reduce((sum, { x, y }) => [sum[0] + x / units.length, sum[1] + y / units.length], [0, 0]);
        this.lines(dashed(pairsOf([from, ...places.map(({ x, y }) => [x, y])]), DASH[0] / zoom, DASH[1] / zoom), zoom, { color: token(COLORS[kind]) });
        if (canClose && places.length > 1) this.graphics.ellipse(places[0].x, places[0].y, 16 / zoom, 9 / zoom).stroke({ width: 2 / zoom, color: token("signal-select") });
        places.forEach((place, i) => this.flag(place, i + 1, zoom, COLORS[kind]));
    }

    drawConvoy(convoy, interpolation, zoom, flags) {
        const leader = this.world.getEntityById(convoy.leaderId ?? convoy.order[0]);
        if (!leader?.active) return;
        const ids = [leader.id];
        // The flags are the places that a drag can move, so a flag that is held shows where its line will go
        const ahead = placesBefore(leader, this.world).filter((place) => place.convoy === convoy);
        const held = ahead.findIndex((_, i) => this.shown({ fromEnd: ahead.length - 1 - i }, ids).isHeld);
        const first = convoy.places.length - ahead.length;
        const shownConvoy = held < 0 ? convoy : { ...convoy, places: convoy.places.map((place, i) => (i === first + held ? { ...place, x: this.places.held.x, y: this.places.held.y } : place)) };
        const { now, later, marks } = convoyLines(shownConvoy, leader, interpolation);
        this.lines(dashed(later, DASH[0] / zoom, DASH[1] / zoom), zoom, { alpha: 0.8 });
        this.lines(now, zoom);
        ahead.forEach(({ x, y }, i) => flags.push({ x, y, fromEnd: ahead.length - 1 - i, ids }));
        marks.forEach((mark, i) => this.flag(mark, mark.label, zoom, MOVE, { isHeld: i === held }));
    }

    drawParty(party, interpolation, zoom) {
        const g = this.graphics;
        const tileSize = this.world.scoutSystem?.map?.tileSize;
        if (!tileSize) return;
        // Ground that still has to be seen is tinted; it clears square by square
        for (const { cx, cy, state, all } of party.squares) {
            if (state !== 0) continue;
            for (let row = 0; row < SQUARE; row++) {
                let from = -1;
                for (let i = 0; i <= SQUARE; i++) {
                    const isIn = i < SQUARE && (all & (1 << (row * SQUARE + i))) !== 0;
                    if (isIn && from < 0) from = i;
                    if (!isIn && from >= 0) {
                        g.rect((cx * SQUARE + from) * tileSize, (cy * SQUARE + row) * tileSize, (i - from) * tileSize, tileSize);
                        from = -1;
                    }
                }
            }
        }
        g.fill({ color: token(MOVE), alpha: 0.14 });
        this.lines(cutLine(areaOutline(party, tileSize), DASH[0] / zoom, DASH[1] / zoom), zoom, { width: 2, alpha: 0.9 });
        for (const { ids, goal, state } of party.pairs) {
            const first = this.world.getEntityById(ids[0]);
            if (!goal || !first?.active) continue;
            const isAway = state === "away";
            this.lines(pairsOf(wayOf(first, interpolation)), zoom, isAway ? { color: token(ENEMY) } : {});
            g.circle(goal.x, goal.y, 7 / zoom).fill({ color: token("color-void"), alpha: 0.7 }).stroke({ width: 2 / zoom, color: token(isAway ? ENEMY : MOVE) });
        }
        const { x, y } = party.home;
        const r = 9 / zoom;
        g.poly([x - r, y + r, x - r, y - r * 0.2, x, y - r, x + r, y - r * 0.2, x + r, y + r]).fill({ color: token("color-void"), alpha: 0.7 }).stroke({ width: 2 / zoom, color: token(MOVE) });
    }

    /** What they do stands over the group, and a dashed line goes to the place or target that the player chose. */
    drawTask(task, zoom) {
        const units = task.ids.map((id) => this.world.getEntityById(id)).filter((entity) => entity?.active).map((entity) => entity.getComponent(TransformComponent));
        if (units.length === 0) return;
        const x = units.reduce((sum, unit) => sum + unit.x, 0) / units.length;
        const y = units.reduce((sum, unit) => sum + unit.y, 0) / units.length;
        const target = task.targetId ? this.world.getEntityById(task.targetId) : null;
        const goal = target?.active && (this.world.canSeeEntity?.(this.playerId, target) ?? true) ? target.getComponent(TransformComponent) : task.place;
        if (goal) {
            this.lines(dashed(pairsOf([[x, y], [goal.x, goal.y]]), DASH[0] / zoom, DASH[1] / zoom), zoom, { alpha: 0.7 });
            this.graphics.circle(goal.x, goal.y, 9 / zoom).stroke({ width: 2.5 / zoom, color: token(target ? ENEMY : MOVE) });
        }
        this.write(sayOf(task, (type) => this.nameOf(type)), x, Math.min(...units.map((unit) => unit.y)) - 46 / zoom, zoom);
    }

    drawFind({ type, x, y }, zoom) {
        const r = 8 / zoom;
        this.graphics.poly([x, y - r, x + r, y, x, y + r, x - r, y]).fill({ color: token("color-void"), alpha: 0.8 }).stroke({ width: 2 / zoom, color: token(ENEMY) });
        this.graphics.circle(x, y, 2 / zoom).fill(token(ENEMY));
        this.write(this.nameOf(type), x, y + 20 / zoom, zoom);
    }

    destroy() {
        this.container.destroy({ children: true });
    }
}
