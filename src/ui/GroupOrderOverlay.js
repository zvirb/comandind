/**
 * The way of a selected convoy, the area of selected scouts, and the enemies that scouts of the player's side have
 * found (U50, docs/gameplay/teams-and-parade.md). Everything comes from `match.convoys` and `match.scouting`.
 */

import * as PIXI from "pixi.js";
import { MovementComponent, TransformComponent } from "../ecs/Component.js";
import { SQUARE } from "../ecs/orders/ScoutSystem.js";
import { PIXI_COLORS, pixiTextStyle } from "../theme/pixi.js";
import { cutLine } from "./FuelRangeOverlay.js";

const token = (name) => PIXI_COLORS[name].color;
const MOVE = "signal-move";
const ENEMY = "signal-attack";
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
    constructor(application, { world, match, selection, playerId, unitDefs = null, buildingDefs = null }) {
        Object.assign(this, { world, match, selection, playerId, unitDefs, buildingDefs });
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
        for (const convoy of convoys) this.drawConvoy(convoy, interpolation, zoom);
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

    drawConvoy(convoy, interpolation, zoom) {
        const leader = this.world.getEntityById(convoy.leaderId ?? convoy.order[0]);
        if (!leader?.active) return;
        const { now, later, marks } = convoyLines(convoy, leader, interpolation);
        this.lines(dashed(later, DASH[0] / zoom, DASH[1] / zoom), zoom, { alpha: 0.8 });
        this.lines(now, zoom);
        const r = 11 / zoom;
        for (const { x, y, label } of marks) {
            this.graphics.poly([x, y - r, x + r, y, x, y + r, x - r, y]).fill({ color: token("color-void"), alpha: 0.85 }).stroke({ width: 2 / zoom, color: token(MOVE) });
            this.write(label, x, y, zoom);
        }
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
