/**
 * How far the selected aircraft can fly (FU04, docs/gameplay/fuel-and-supply.md):
 * three lines on the map, and a label at the pointer for an order that leaves no
 * fuel to spare or is refused. Both come from AircraftFuel.js, which also judges
 * the order itself, so the map never says anything else than the click.
 */

import * as PIXI from "pixi.js";
import { TransformComponent, UnitComponent } from "../ecs/Component.js";
import { AircraftComponent } from "../ecs/air/AirUnits.js";
import { FUEL_ZONES, fuelReachAt } from "../ecs/air/AircraftFuel.js";
import { sideOf } from "../ecs/combat/targeting.js";
import { FuelComponent } from "../ecs/supply/fuel.js";
import { PIXI_COLORS, pixiTextStyle } from "../theme/pixi.js";

const token = (name) => PIXI_COLORS[name].color;
const TURN = Math.PI * 2;
const ANGLES = 180;
/** Where they can land is looked up this often, in ms of the match: it goes through everything on the map. */
const SITES_MS = 500;
/** Screen px from the pointer to the label. */
const LABEL_OFFSET = { x: 20, y: 18 };

/** The line of each zone. Solid, dashed and dotted, so that nobody has to tell them by colour. Screen px. */
export const RANGE_LINES = Object.freeze({
    red: Object.freeze({ color: "status-power-low", on: 2.5, off: 7 }),
    yellow: Object.freeze({ color: "status-power-warn", on: 14, off: 9 }),
    green: Object.freeze({ color: "status-hp-high", on: Infinity, off: 0 })
});

/**
 * Pieces of a closed line, as `[x1, y1, x2, y2]`. Only what lies in `view` is cut up.
 * @param {number[][]} points
 * @param {number} on - length of a dash; Infinity for a solid line
 */
export function cutLine(points, on, off, view = null) {
    const pieces = [];
    let along = 0;
    for (let i = 0; i < points.length; i++) {
        const [x1, y1] = points[i];
        const [x2, y2] = points[(i + 1) % points.length];
        const length = Math.hypot(x2 - x1, y2 - y1);
        const isSeen = !view || (Math.max(x1, x2) >= view.x && Math.min(x1, x2) <= view.x + view.width
            && Math.max(y1, y2) >= view.y && Math.min(y1, y2) <= view.y + view.height);
        if (isSeen && length > 0) {
            if (on === Infinity) pieces.push([x1, y1, x2, y2]);
            else {
                const at = (d) => [x1 + ((x2 - x1) * d) / length, y1 + ((y2 - y1) * d) / length];
                for (let d = -(along % (on + off)); d < length; d += on + off) {
                    const from = Math.max(0, d);
                    const to = Math.min(length, d + on);
                    if (to > from) pieces.push([...at(from), ...at(to)]);
                }
            }
        }
        along += length;
    }
    return pieces;
}

/** What the label at the pointer says, or null while all of them get home with fuel to spare. */
export function fuelLabel(verdict) {
    if (!verdict) return null;
    const { aircraft, refused, beyond, risky, blocked } = verdict;
    if (blocked) {
        return { kind: "refused", text: beyond === aircraft ? "Out of fuel range\nNot even one way" : "Out of fuel range\nNo way back" };
    }
    if (refused > 0) return { kind: "refused", text: `Out of fuel range\n${refused} of ${aircraft} aircraft stay` };
    return risky > 0 ? { kind: "risky", text: "Just in range\nNo fuel to spare" } : null;
}

export class FuelRangeOverlay {
    /**
     * @param {Application} application
     * @param {object} options
     * @param {AircraftFuel} options.fuel
     * @param {SelectionSystem} options.selection
     * @param {string} options.playerId
     */
    constructor(application, { fuel, selection, playerId }) {
        this.fuel = fuel;
        this.selection = selection;
        this.playerId = playerId;
        this.sites = new Map(); // by kind of aircraft and airfield: what it can land on
        this.sitesUntil = -Infinity;
        this.hover = null; // the order under the pointer: { x, y, verdict }
        this.container = new PIXI.Container();
        this.container.label = "fuel-range";
        this.graphics = new PIXI.Graphics();
        this.text = new PIXI.Text({ text: "", style: { ...pixiTextStyle("font-caption"), align: "left" } });
        this.text.visible = false;
        this.container.addChild(this.graphics, this.text);
        application.addToLayer(this.container, "ui"); // above the fog: a range is no secret
    }

    /** The player's own selected aircraft. */
    aircraft() {
        return [...this.selection.selectedEntities].filter((entity) => (
            entity?.active && entity.getComponent(FuelComponent)?.flight && sideOf(entity) === this.playerId));
    }

    tankOf(entity) {
        const now = this.fuel.world.simTimeMs;
        // Also after a saved match was loaded, which can be earlier
        if (now >= this.sitesUntil || now < this.sitesUntil - SITES_MS) {
            this.sites.clear();
            this.sitesUntil = now + SITES_MS;
        }
        const unit = entity.getComponent(UnitComponent);
        const key = entity.hasComponent(AircraftComponent) || !unit ? entity.id : `${unit.unitType}|${unit.faction}|${unit.parkedAirfieldId}`;
        if (!this.sites.has(key)) this.sites.set(key, this.fuel.sitesFor(entity));
        return this.fuel.tankOf(entity, this.sites.get(key));
    }

    /**
     * How the order to go to a place would be taken by what is selected.
     * @returns {{aircraft:number, refused:number, beyond:number, risky:number, blocked:boolean}|null} null without aircraft
     */
    judge({ x, y }) {
        const aircraft = this.aircraft();
        if (aircraft.length === 0) return null;
        const verdict = { aircraft: aircraft.length, refused: 0, beyond: 0, risky: 0, blocked: false };
        for (const entity of aircraft) {
            const { ok, isRisky, zone } = this.fuel.check(entity, x, y, this.tankOf(entity));
            if (!ok) verdict.refused++;
            if (zone === FUEL_ZONES.BEYOND) verdict.beyond++;
            if (isRisky) verdict.risky++;
        }
        const movers = [...this.selection.selectedEntities].filter((entity) => entity?.active && entity.hasComponent(UnitComponent)).length;
        verdict.blocked = verdict.refused === aircraft.length && verdict.refused >= movers;
        return verdict;
    }

    /** The order that a click would give now, at `pointer`, about `goal`. Null takes the label away. */
    setHover(pointer, goal = pointer) {
        const verdict = pointer && this.judge(goal);
        this.hover = verdict ? { x: pointer.x, y: pointer.y, verdict } : null;
        return verdict || null;
    }

    /** The three lines round the middle of the selected aircraft, as far as all of them get. */
    outlines(interpolation = 1) {
        const aircraft = this.aircraft();
        if (aircraft.length === 0) return null;
        const tanks = aircraft.map((entity) => ({
            ...this.tankOf(entity), from: entity.getComponent(TransformComponent).getInterpolated(interpolation)
        }));
        const origin = { x: 0, y: 0 };
        for (const { from } of tanks) {
            origin.x += from.x / tanks.length;
            origin.y += from.y / tanks.length;
        }
        const lines = { green: [], yellow: [], red: [] };
        for (let i = 0; i < ANGLES; i++) {
            const angle = (i / ANGLES) * TURN;
            const reach = fuelReachAt(tanks, origin, angle);
            for (const zone of Object.keys(lines)) {
                lines[zone].push([origin.x + Math.cos(angle) * reach[zone], origin.y + Math.sin(angle) * reach[zone]]);
            }
        }
        for (const zone of Object.keys(lines)) {
            if (lines[zone].every(([x, y]) => Math.hypot(x - origin.x, y - origin.y) < 1)) lines[zone] = [];
        }
        return { origin, ...lines };
    }

    render(interpolation, zoom = 1) {
        const g = this.graphics;
        g.clear();
        const outlines = this.outlines(interpolation);
        this.showLabel(outlines ? this.hover : null, zoom);
        if (!outlines) return;
        const view = this.selection.getViewportWorldBounds();
        for (const [zone, { color, on, off }] of Object.entries(RANGE_LINES)) {
            const pieces = cutLine(outlines[zone], on / zoom, off / zoom, view);
            if (pieces.length === 0) continue;
            for (const line of [{ width: 5 / zoom, color: token("color-void"), alpha: 0.5 }, { width: 2.5 / zoom, color: token(color), alpha: 0.95 }]) {
                for (const [x1, y1, x2, y2] of pieces) g.moveTo(x1, y1).lineTo(x2, y2);
                g.stroke({ ...line, cap: "round" });
            }
        }
    }

    showLabel(hover, zoom) {
        const label = fuelLabel(hover?.verdict);
        this.text.visible = Boolean(label);
        if (!label) return;
        const color = token(label.kind === "risky" ? "status-power-warn" : "status-power-low");
        if (this.text.text !== label.text) this.text.text = label.text;
        if (this.text.style.fill !== color) this.text.style.fill = color;
        this.text.scale.set(1 / zoom);
        const { width, height } = this.text;
        // Left of the pointer where it would leave the screen
        const view = this.selection.getViewportWorldBounds();
        const isCut = view && hover.x + width + (LABEL_OFFSET.x + 40) / zoom > view.x + view.width;
        const x = isCut ? hover.x - width - 48 / zoom : hover.x + LABEL_OFFSET.x / zoom;
        const y = hover.y + LABEL_OFFSET.y / zoom;
        this.text.position.set(x + 28 / zoom, y);
        // The sign: a triangle for a warning, a struck circle for a refusal
        const g = this.graphics;
        g.roundRect(x - 4 / zoom, y - 4 / zoom, width + 40 / zoom, height + 8 / zoom, 4 / zoom)
            .fill({ color: token("color-void"), alpha: 0.82 }).stroke({ width: 1.5 / zoom, color });
        const [cx, cy, r] = [x + 11 / zoom, y + height / 2, 9 / zoom];
        if (label.kind === "risky") {
            g.poly([cx, cy - r, cx + r, cy + r * 0.8, cx - r, cy + r * 0.8]).fill(color);
            g.moveTo(cx, cy - r * 0.35).lineTo(cx, cy + r * 0.25).stroke({ width: 2 / zoom, color: token("color-void") });
            g.circle(cx, cy + r * 0.52, 1.2 / zoom).fill(token("color-void"));
        } else {
            g.circle(cx, cy, r).stroke({ width: 2.5 / zoom, color });
            g.moveTo(cx - r * 0.7, cy + r * 0.7).lineTo(cx + r * 0.7, cy - r * 0.7).stroke({ width: 2.5 / zoom, color });
        }
    }

    destroy() {
        this.container.destroy({ children: true });
    }
}
