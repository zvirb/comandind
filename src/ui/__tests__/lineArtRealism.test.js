/**
 * B32: Unit tests for smooth railway curvature, station portal entry,
 * pylon/substation wire attachments across 16 directions, day/dusk/night
 * line shading, ground cast shadow fading, and train night headlamps.
 */

import { getDayNightClock, getRoundSteps } from "../../game/dayNight.js";
import {
    buildRailwayCenterline,
    resolvePowerWireAnchors,
    resolvePowerWireStretches,
    smoothLinePath,
    stationPortalFor
} from "../../ecs/economy/lineGeometry.js";
import {
    drawLine,
    drawPowerLine,
    lineSunShadowAlpha,
    shadeLineColor,
    WIRE_PX,
    wireSag,
    wireUnit
} from "../kit/lineArt.js";
import { BuildingComponent, SpriteComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { Entity } from "../../ecs/Entity.js";
import { World } from "../../ecs/World.js";
import { TrainComponent } from "../../ecs/economy/TransportSystem.js";
import { NightLookSystem } from "../../rendering/NightLookSystem.js";

const T = 48;

function makeGraphicsSpy() {
    const ops = [];
    const g = {
        ops,
        clear() { ops.length = 0; return g; },
        moveTo(x, y) { ops.push(["moveTo", x, y]); return g; },
        lineTo(x, y) { ops.push(["lineTo", x, y]); return g; },
        quadraticCurveTo(cx, cy, x, y) { ops.push(["quad", cx, cy, x, y]); return g; },
        circle(x, y, r) { ops.push(["circle", x, y, r]); return g; },
        poly(pts) { ops.push(["poly", pts]); return g; },
        stroke(style) { ops.push(["stroke", style]); return g; },
        fill(style) { ops.push(["fill", style]); return g; }
    };
    return g;
}

function makeBuildingEntity(id, type, faction, x, y, wTiles, hTiles) {
    const e = new Entity(id);
    e.addComponent(new TransformComponent(x, y, 0));
    const b = new BuildingComponent(type, faction, wTiles * T, hTiles * T);
    b.constructing = false;
    e.addComponent(b);
    return e;
}

function angleDiff(a, b) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return Math.abs(d);
}

describe("smoothLinePath & buildRailwayCenterline (B32)", () => {
    test("rounds 90-degree railway bend smoothly with continuous tangent and parallel offset rails", () => {
        const control = [
            { x: 0, y: 0 },
            { x: 300, y: 0 },
            { x: 300, y: 300 }
        ];
        const samples = smoothLinePath(control, { kind: "railway", tileSize: T, stepPx: 10 });
        expect(samples.length).toBeGreaterThan(45);

        let maxTurnDeg = 0;
        for (let i = 1; i < samples.length; i++) {
            const deg = (angleDiff(samples[i - 1].angle, samples[i].angle) * 180) / Math.PI;
            if (deg > maxTurnDeg) maxTurnDeg = deg;
        }
        expect(maxTurnDeg).toBeLessThan(12);

        // Parallel offset rails at ±7.5 px never invert or cross each other
        for (let i = 1; i < samples.length; i++) {
            const prevL = { x: samples[i - 1].x - samples[i - 1].nx * 7.5, y: samples[i - 1].y - samples[i - 1].ny * 7.5 };
            const curL = { x: samples[i].x - samples[i].nx * 7.5, y: samples[i].y - samples[i].ny * 7.5 };
            const prevR = { x: samples[i - 1].x + samples[i - 1].nx * 7.5, y: samples[i - 1].y + samples[i - 1].ny * 7.5 };
            const curR = { x: samples[i].x + samples[i].nx * 7.5, y: samples[i].y + samples[i].ny * 7.5 };
            const seg = { x: samples[i].x - samples[i - 1].x, y: samples[i].y - samples[i - 1].y };
            // Both rails advance in the same forward direction as the centerline
            expect((curL.x - prevL.x) * seg.x + (curL.y - prevL.y) * seg.y).toBeGreaterThan(0);
            expect((curR.x - prevR.x) * seg.x + (curR.y - prevR.y) * seg.y).toBeGreaterThan(0);
        }
    });

    test("stationPortalFor targets East/West open rail beds at y + 14 px for horizontal 3x2 stations", () => {
        const station = makeBuildingEntity(1, "rail-station", "factionA", 240, 240, 3, 2);
        const east = stationPortalFor(station, { x: 800, y: 240 }, T);
        expect(east.axis).toBe("horizontal");
        expect(east.portal.x).toBe(240 + 1.5 * T);
        expect(east.portal.y).toBe(240 + 14);
        expect(east.approach).toBeNull();

        const westFromBehind = stationPortalFor(station, { x: 200, y: 520 }, T);
        expect(westFromBehind.portal.x).toBe(240 - 1.5 * T);
        expect(westFromBehind.portal.y).toBe(240 + 14);
        expect(westFromBehind.approach).not.toBeNull();
        expect(westFromBehind.approach.x).toBeLessThan(westFromBehind.portal.x);
    });

    test("buildRailwayCenterline connects two horizontal stations smoothly along track beds", () => {
        const a = makeBuildingEntity(1, "rail-station", "factionA", 200, 200, 3, 2);
        const b = makeBuildingEntity(2, "rail-station", "factionA", 900, 440, 3, 2);
        const samples = buildRailwayCenterline(a, [{ x: 550, y: 214 }, { x: 550, y: 454 }], b, T);
        expect(samples[0].y).toBeCloseTo(214, 1);
        expect(samples[samples.length - 1].y).toBeCloseTo(454, 1);
        expect(samples[0].x).toBeCloseTo(200 - 0.35 * T, 0);
        expect(samples[samples.length - 1].x).toBeCloseTo(900 + 0.35 * T, 0);
    });
});

describe("resolvePowerWireAnchors & stretches (B32)", () => {
    test("returns finite non-crossing twin attachment points across all 16 directions", () => {
        for (let i = 0; i < 16; i++) {
            const angle = (i / 16) * Math.PI * 2;
            const dx = Math.cos(angle) * 240;
            const dy = Math.sin(angle) * 240;
            const p0 = makeBuildingEntity(1, "pylon", "factionA", 0, 0, 1, 1);
            const p1 = makeBuildingEntity(2, "pylon", "factionA", dx, dy, 1, 1);
            const [a0, a1] = resolvePowerWireAnchors([p0, p1], { tileSize: T });
            // The arm is 22 wide across the screen and, seen from above at a slant, 8 in depth
            const width = Math.hypot(a0.left.x - a0.right.x, a0.left.y - a0.right.y);
            expect(width).toBeGreaterThanOrEqual(7.99);
            expect(width).toBeLessThanOrEqual(22.01);
            expect(a0.y).toBe(-20);
            // Twin vectors stay parallel (never cross between a0 and a1)
            const vL = { x: a1.left.x - a0.left.x, y: a1.left.y - a0.left.y };
            const vR = { x: a1.right.x - a0.right.x, y: a1.right.y - a0.right.y };
            expect(vL.x * vR.x + vL.y * vR.y).toBeGreaterThan(0);
        }
    });

    test("uses faction-specific substation gantry heights and respects sprite wirePoints override", () => {
        const subA = makeBuildingEntity(1, "substation", "factionA", 0, 0, 2, 2);
        const subB = makeBuildingEntity(2, "substation", "factionB", 0, 0, 2, 2);
        const subC = makeBuildingEntity(3, "substation", "factionC", 0, 0, 2, 2);
        const end = makeBuildingEntity(4, "pylon", "factionA", 300, 0, 1, 1);

        expect(resolvePowerWireAnchors([subA, end], { tileSize: T })[0].y).toBe(-56);
        expect(resolvePowerWireAnchors([subB, end], { tileSize: T })[0].y).toBe(-42);
        expect(resolvePowerWireAnchors([subC, end], { tileSize: T })[0].y).toBe(-57);

        const textures = {
            getSpriteConfig: (id) => (id === "a-pylon" ? { wirePoints: { left: [-12, -20], right: [12, -20] } } : null)
        };
        const p = makeBuildingEntity(5, "pylon", "factionA", 100, 100, 1, 1);
        const [a] = resolvePowerWireAnchors([p, end], { textures, tileSize: T });
        expect(a.left).toEqual({ x: 88, y: 80 });
        expect(a.right).toEqual({ x: 112, y: 80 });
    });

    test("wires end at the substation's outer insulators and never cross on the way to the first pylon (B49)", () => {
        for (let i = 0; i < 16; i++) {
            const angle = (i / 16) * Math.PI * 2;
            const sub = makeBuildingEntity(1, "substation", "factionA", 0, 0, 2, 2);
            const post = makeBuildingEntity(2, "pylon", "factionA", Math.cos(angle) * 280, Math.sin(angle) * 280, 1, 1);
            for (const pair of [[sub, post], [post, sub]]) {
                const anchors = resolvePowerWireAnchors(pair, { tileSize: T });
                const gantry = anchors.find((a) => a.kind === "substation");
                const pylon = anchors.find((a) => a.kind === "pylon");
                expect([gantry.left.x, gantry.right.x].sort((a, b) => a - b)).toEqual([-22, 22]);
                expect([gantry.left.y, gantry.right.y]).toEqual([-56, -56]);
                const side = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
                const cross = side(gantry.left, pylon.left, gantry.right) !== side(gantry.left, pylon.left, pylon.right)
                    && side(gantry.right, pylon.right, gantry.left) !== side(gantry.right, pylon.right, pylon.left);
                expect(cross).toBe(false);
            }
        }
    });

    test("wires keep 1 to 1.5 px on the screen at every zoom and hang between pylons (B49)", () => {
        for (const zoom of [0.5, 0.83, 1, 2]) {
            const onScreen = WIRE_PX * wireUnit(zoom) * zoom;
            expect(onScreen).toBeGreaterThanOrEqual(1);
            expect(onScreen).toBeLessThanOrEqual(1.5);
        }
        expect(wireSag(288)).toBeGreaterThan(20);
    });

    test("flags torn stretches so severed wires droop from surviving pylons", () => {
        const s0 = makeBuildingEntity(1, "substation", "factionA", 0, 0, 2, 2);
        const p1 = makeBuildingEntity(2, "pylon", "factionA", 150, 0, 1, 1);
        const missing = null;
        const p2 = makeBuildingEntity(4, "pylon", "factionA", 450, 0, 1, 1);
        const s1 = makeBuildingEntity(5, "substation", "factionA", 600, 0, 2, 2);

        const stretches = resolvePowerWireStretches([s0, p1, missing, p2, s1], { tileSize: T });
        expect(stretches).toHaveLength(2);
        expect(stretches[0].tornBefore).toBe(false);
        expect(stretches[0].tornAfter).toBe(true);
        expect(stretches[1].tornBefore).toBe(true);
        expect(stretches[1].tornAfter).toBe(false);

        const g = makeGraphicsSpy();
        drawPowerLine(g, stretches[0].anchors, { live: false, tornAfter: true });
        // Last anchor pylon draws two drooping tails (4 quads for tails + 2*3 for span)
        const quads = g.ops.filter(([op]) => op === "quad");
        expect(quads.length).toBeGreaterThanOrEqual(8);
    });
});

describe("day/night shading, shadows, highlight mode and train headlamps (B32)", () => {
    const timing = getRoundSteps();
    const noonClock = getDayNightClock(timing.noonStep);
    const duskClock = getDayNightClock(timing.duskStep);
    const midnightClock = getDayNightClock(timing.midnightStep);

    test("darkens lines smoothly at dusk and night, warms lit base tiles, and fades ground shadows", () => {
        const baseColor = 0xc7d2dd;
        const noon = shadeLineColor(baseColor, { clock: noonClock, tileLight: 1 });
        const dusk = shadeLineColor(baseColor, { clock: duskClock, tileLight: 0.5 });
        const nightDark = shadeLineColor(baseColor, { clock: midnightClock, tileLight: midnightClock.ambientLight });
        const nightLit = shadeLineColor(baseColor, { clock: midnightClock, tileLight: 0.9 });

        expect(noon).toBe(baseColor);
        const luma = (c) => (((c >> 16) & 255) * 299 + ((c >> 8) & 255) * 587 + (c & 255) * 114) / 1000;
        expect(luma(dusk)).toBeLessThan(luma(noon));
        expect(luma(nightDark)).toBeLessThan(luma(dusk));
        expect(luma(nightLit)).toBeGreaterThan(luma(nightDark));

        expect(lineSunShadowAlpha({ clock: noonClock }, 0.34)).toBeCloseTo(0.34, 4);
        expect(lineSunShadowAlpha({ clock: midnightClock }, 0.34)).toBe(0);
    });

    test("power lines render weathered dark steel by default and yellow signal only when highlighted", () => {
        const p0 = makeBuildingEntity(1, "pylon", "factionA", 0, 0, 1, 1);
        const p1 = makeBuildingEntity(2, "pylon", "factionA", 200, 0, 1, 1);
        const anchors = resolvePowerWireAnchors([p0, p1], { tileSize: T });

        const gDefault = makeGraphicsSpy();
        drawPowerLine(gDefault, anchors, { live: true, highlighted: false, lighting: { clock: noonClock, tileLight: 1 } });
        const defaultColors = gDefault.ops.filter(([op]) => op === "stroke").map(([, s]) => s.color);
        expect(defaultColors).not.toContain(0xf4d35e);
        expect(defaultColors).toContain(0x262d35);

        const gHighlight = makeGraphicsSpy();
        drawPowerLine(gHighlight, anchors, { live: true, highlighted: true, lighting: { clock: noonClock, tileLight: 1 } });
        const highlightColors = gHighlight.ops.filter(([op]) => op === "stroke").map(([, s]) => s.color);
        expect(highlightColors).toContain(0xf4d35e);
    });

    test("drawLine renders realistic railway and pipeline geometry without throwing", () => {
        const gRail = makeGraphicsSpy();
        drawLine(gRail, "railway", [{ x: 0, y: 0 }, { x: 240, y: 0 }, { x: 240, y: 240 }], { live: true, lighting: { clock: noonClock, tileLight: 1 } });
        expect(gRail.ops.filter(([op]) => op === "circle").length).toBeGreaterThan(20); // tie plates

        const gPipe = makeGraphicsSpy();
        drawLine(gPipe, "pipeline", [{ x: 0, y: 0 }, { x: 300, y: 0 }], { live: true, lighting: { clock: midnightClock, tileLight: 0.2 } });
        expect(gPipe.ops.filter(([op]) => op === "stroke").length).toBeGreaterThan(4);
    });

    test("NightLookSystem projects headlamp cone and red tail lamp for trains at night", () => {
        const world = new World();
        const train = world.createEntity();
        train.addComponent(new TransformComponent(200, 200, 0));
        train.addComponent(new SpriteComponent());
        train.addComponent(new UnitComponent("train", "factionA"));
        train.addComponent(new TrainComponent("railway", 1, 2));
        world.refreshEntity(train);

        const added = [];
        const dayNight = {
            lighting: { clock: midnightClock, sources: [] },
            getTileLight: () => midnightClock.ambientLight
        };
        const nightLook = new NightLookSystem(world, {
            application: { addToLayer: (c) => added.push(c) },
            dayNight,
            tileSize: T
        });
        world.addSystem(nightLook);
        nightLook.render(1);

        expect(nightLook.used).toBe(2);
        const tints = nightLook.sprites.slice(0, 2).map((s) => s.tint);
        expect(tints).toContain(0xffe6a8); // warm headlamp
        expect(tints).toContain(0xff4a36); // red tail lamp
        nightLook.destroy();
    });
});
