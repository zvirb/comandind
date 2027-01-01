import { World } from "../../ecs/World.js";
import { TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { AircraftFuel, FUEL_ZONES, fuelReachAt, fuelZoneAt } from "../../ecs/air/AircraftFuel.js";
import { FuelComponent, isLowOnFuel } from "../../ecs/supply/fuel.js";
import { resolveMatchCursor } from "../cursorResolver.js";
import { FuelRangeOverlay, RANGE_LINES, cutLine, fuelLabel } from "../FuelRangeOverlay.js";

const T = 48;
const point = (x, y) => ({ x: x * T, y: y * T });
const tank = (fuel, from, sites, rest = {}) => ({ from, fuel, sites: sites.map((site, id) => ({ id, ...site })), ...rest });
const ORDER = [FUEL_ZONES.GREEN, FUEL_ZONES.YELLOW, FUEL_ZONES.RED, FUEL_ZONES.BEYOND];

describe("how far aircraft reach at every angle", () => {
    test("over the landing place they are circles: with the reserve, without it, and one way", () => {
        for (const [fuel, half] of [[110, 1], [55, 0.5]]) {
            for (let angle = 0; angle < 6; angle += 0.5) {
                const reach = fuelReachAt([tank(fuel, point(5, 5), [point(5, 5)])], point(5, 5), angle);
                expect(reach.green / T).toBeCloseTo(50 * half, 6);
                expect(reach.yellow / T).toBeCloseTo(55 * half, 6);
                expect(reach.red / T).toBeCloseTo(110 * half, 6);
            }
        }
    });

    test("every line is exactly where the check of an order changes its answer", () => {
        const sites = [point(0, 0), point(70, 30)];
        const groups = [
            [tank(100, point(20, 10), sites)],
            [tank(60, point(20, 10), sites, { burnPerTile: 0.7, reserveRatio: 0.2 })],
            [tank(100, point(20, 10), sites), tank(70, point(24, 12), sites), tank(90, point(18, 6), sites.slice(0, 1))]
        ];
        for (const tanks of groups) {
            const origin = { x: 0, y: 0 };
            for (const { from } of tanks) [origin.x, origin.y] = [origin.x + from.x / tanks.length, origin.y + from.y / tanks.length];
            for (let angle = 0; angle < 6.28; angle += 0.2) {
                const reach = fuelReachAt(tanks, origin, angle);
                const worstAt = (r) => Math.max(...tanks.map((t) => ORDER.indexOf(fuelZoneAt({
                    ...t, target: { x: origin.x + Math.cos(angle) * r, y: origin.y + Math.sin(angle) * r }
                }).zone)));
                expect(reach.green).toBeGreaterThan(0);
                for (const [i, zone] of ["green", "yellow", "red"].entries()) {
                    expect(worstAt(reach[zone] - 0.5)).toBeLessThanOrEqual(i);
                    expect(worstAt(reach[zone] + 0.5)).toBeGreaterThan(i);
                }
            }
        }
    });

    test("the tightest of several aircraft counts", () => {
        const at = point(0, 0);
        const reach = fuelReachAt([tank(110, at, [at]), tank(55, at, [at])], at, 1);
        expect(reach).toEqual(fuelReachAt([tank(55, at, [at])], at, 1));
    });

    test("no way back from where it is: only the way there is left", () => {
        const reach = fuelReachAt([tank(20, point(0, 0), [point(50, 0)])], point(0, 0), 0);
        expect(reach).toMatchObject({ green: 0, yellow: 0 });
        expect(reach.red / T).toBeCloseTo(20, 6);
        expect(fuelReachAt([tank(20, point(0, 0), [])], point(0, 0), 0)).toMatchObject({ green: 0, yellow: 0 });
    });
});

describe("the overlay", () => {
    let world;
    let fuel;
    let selection;
    let overlay;
    const FIELD = point(10, 10);

    function unit(x, y, amount = null, faction = "factionA") {
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent(x * T, y * T));
        entity.addComponent(new UnitComponent("rifle", faction));
        if (amount !== null) {
            entity.addComponent(new FuelComponent({ range: 110, flightMode: "runway" }));
            entity.getComponent(FuelComponent).amount = amount;
        }
        return entity;
    }

    beforeEach(() => {
        world = new World();
        fuel = new AircraftFuel({ world, tileSize: T });
        fuel.sitesFor = jest.fn(() => [{ id: 1, ...FIELD }]);
        selection = { selectedEntities: new Set(), getViewportWorldBounds: () => null };
        overlay = new FuelRangeOverlay({ addToLayer: jest.fn() }, { fuel, selection, playerId: "factionA" });
        // Measuring a text needs a canvas that jest does not have
        Object.defineProperties(overlay.text, { width: { value: 90 }, height: { value: 32 } });
    });
    const select = (...entities) => { selection.selectedEntities = new Set(entities); };
    const radius = ({ origin, ...lines }, zone) => lines[zone].map(([x, y]) => Math.hypot(x - origin.x, y - origin.y) / T);

    test("the lines have the radii of the order check for full, half full and mixed selections", () => {
        const full = unit(10, 10, 110);
        const half = unit(10, 10, 55);
        for (const [who, green] of [[[full], 50], [[half], 25], [[full, half], 25], [[full, half, unit(4, 4)], 25]]) {
            select(...who);
            const lines = overlay.outlines();
            for (const r of radius(lines, "green")) expect(r).toBeCloseTo(green, 5);
            for (const r of radius(lines, "yellow")) expect(r).toBeCloseTo(green * 1.1, 5);
            for (const r of radius(lines, "red")) expect(r).toBeCloseTo(green * 2.2, 5);
        }
    });

    test("nothing for ground units and for aircraft of others", () => {
        select(unit(1, 1), unit(10, 10, 110, "factionB"));
        expect(overlay.outlines()).toBeNull();
        expect(overlay.setHover(point(0, 0))).toBeNull();
        expect(() => overlay.render(1)).not.toThrow();
        expect(overlay.text.visible).toBe(false);
    });

    test("the label: none inside green, a warning inside yellow, and two kinds of refusal beyond", () => {
        select(unit(10, 10, 110));
        const at = (tiles) => overlay.setHover(point(10 + tiles, 10));
        expect(fuelLabel(at(49.9))).toBeNull();
        expect(at(49.9)).toMatchObject({ blocked: false, risky: 0 });
        expect(fuelLabel(at(52))).toEqual({ kind: "risky", text: "Just in range\nNo fuel to spare" });
        expect(at(52).blocked).toBe(false);
        expect(fuelLabel(at(60))).toEqual({ kind: "refused", text: "Out of fuel range\nNo way back" });
        expect(at(60).blocked).toBe(true);
        expect(fuelLabel(at(111))).toEqual({ kind: "refused", text: "Out of fuel range\nNot even one way" });
        overlay.render(1);
        expect(overlay.text.visible).toBe(true);
        overlay.setHover(null);
        overlay.render(1);
        expect(overlay.text.visible).toBe(false);
    });

    test("an attack is judged where the target is, and the label stays at the pointer", () => {
        select(unit(10, 10, 110));
        expect(overlay.setHover(point(12, 10), point(100, 10)).blocked).toBe(true);
        expect(overlay.hover).toMatchObject(point(12, 10));
    });

    test("the order is not refused while a part of the group can take it", () => {
        const empty = unit(10, 10, 20);
        select(unit(10, 10, 110), empty);
        const verdict = overlay.setHover(point(40, 10));
        expect(verdict).toMatchObject({ aircraft: 2, refused: 1, blocked: false });
        expect(fuelLabel(verdict).text).toBe("Out of fuel range\n1 of 2 aircraft stay");
        select(empty, unit(10, 10)); // the soldier goes
        expect(overlay.setHover(point(40, 10)).blocked).toBe(false);
    });

    test("landing places are looked up twice a second for each kind, not for every picture", () => {
        select(unit(10, 10, 110), unit(11, 10, 100), unit(12, 10, 90));
        for (let i = 0; i < 10; i++) overlay.render(1);
        expect(fuel.sitesFor).toHaveBeenCalledTimes(1);
        world.simTimeMs += 600;
        overlay.render(1);
        expect(fuel.sitesFor).toHaveBeenCalledTimes(2);
        world.simTimeMs = 0;
        overlay.render(1);
        expect(fuel.sitesFor).toHaveBeenCalledTimes(3);
    });

    test("solid, dashed and dotted lines, cut up only inside the view", () => {
        expect(RANGE_LINES.green.on).toBe(Infinity);
        expect(RANGE_LINES.yellow.on).toBeGreaterThan(4 * RANGE_LINES.red.on);
        const square = [[0, 0], [100, 0], [100, 100], [0, 100]];
        expect(cutLine(square, Infinity, 0)).toHaveLength(4);
        const length = (pieces) => pieces.reduce((sum, [x1, y1, x2, y2]) => sum + Math.hypot(x2 - x1, y2 - y1), 0);
        expect(length(cutLine(square, 10, 10))).toBeCloseTo(200);
        expect(length(cutLine(square, 10, 10, { x: -5, y: -5, width: 110, height: 10 }))).toBeLessThan(160);
    });
});

describe("the cursor and the fuel warning", () => {
    test("blocked beyond the range, also over ground that nobody has explored", () => {
        const state = { hasSelectedUnits: true, rightClickOrder: "move", outOfFuelRange: true };
        expect(resolveMatchCursor(state)).toBe("blocked");
        expect(resolveMatchCursor({ ...state, explored: false })).toBe("blocked");
        expect(resolveMatchCursor({ ...state, outOfFuelRange: false })).toBe("move");
        expect(resolveMatchCursor({ mode: "attack-move", outOfFuelRange: true })).toBe("blocked");
    });

    test("an aircraft is low near the point at which it turns back, wherever its tank stands", () => {
        const plane = new FuelComponent({ range: 100, flightMode: "runway" });
        Object.assign(plane.flight, { siteId: 1, bingo: 40 });
        plane.amount = 51;
        expect(isLowOnFuel(plane)).toBe(false);
        plane.amount = 50;
        expect(isLowOnFuel(plane)).toBe(true);
        plane.flight.isDown = true;
        expect(isLowOnFuel(plane)).toBe(false);
        const truck = new FuelComponent({ range: 100 });
        truck.amount = 50;
        expect(isLowOnFuel(truck)).toBe(false);
        truck.amount = 20;
        expect(isLowOnFuel(truck)).toBe(true);
    });
});
