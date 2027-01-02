/**
 * How the lines between bases look on the ground and overhead: smooth curved
 * railways with bevelled ballast, sleepers and rolled-steel rails; 3D
 * cylindrical pipelines on concrete cradles with flanges and valves; and
 * weathered overhead power cables hanging from pylon arms and substation
 * gantries (B32).
 *
 * Points are world pixels. Colours adapt continuously to day/dusk/night via
 * `dayNight.js` (`clock` + per-tile `getTileLight`) so lines never look flat
 * or cartoonishly neon at night. Each function only adds shapes.
 */
import { lerpColor, multiplyTint, terrainTintAt } from "../../game/dayNight.js";
import { smoothLinePath, annotatePathSamples } from "../../ecs/economy/lineGeometry.js";
import { PIXI_COLORS } from "../../theme/pixi.js";
import { dashes } from "./worldOverlays.js";

const HALO = 0x0b0d10;
const TORN = 0x6c737c;
/** Width of an overhead cable on the screen, in px. */
export const WIRE_PX = 1.3;
const SIGNAL_YELLOW = 0xf4d35e;

/** Day/night tint and sun-shadow strength for a single world-pixel position. */
export function shadeLineColor(hex, lightingSample = null) {
    const clock = lightingSample?.clock;
    if (!clock || clock.sunlight >= 1) return hex;
    const baseNight = terrainTintAt(clock);
    const tileLight = Number.isFinite(lightingSample?.tileLight) ? lightingSample.tileLight : clock.ambientLight;
    const litFactor = Math.max(0, Math.min(1, (tileLight - clock.ambientLight) / Math.max(0.05, 0.72 - clock.ambientLight)));
    const warmLit = lerpColor(baseNight, 0xfff0d6, litFactor);
    const effectiveTint = lerpColor(warmLit, 0xffffff, clock.sunlight);
    return multiplyTint(hex, effectiveTint);
}

/** Sunlight-scaled ground cast-shadow multiplier (1 at noon, 0 at midnight per M40). */
export function lineSunShadowAlpha(lightingSample = null, baseAlpha = 0.34) {
    const clock = lightingSample?.clock;
    if (!clock) return baseAlpha;
    return baseAlpha * Math.max(0, Math.min(1, clock.sunlight));
}

function sampleLighting(lighting, x, y) {
    if (!lighting) return null;
    if (typeof lighting === "function") return lighting(x, y);
    return lighting;
}

/**
 * Group consecutive path samples into runs that share a quantized lighting
 * factor so long lines darken smoothly across dusk/night/lit-base transitions.
 */
export function splitSamplesByLighting(samples, lighting = null) {
    if (!samples || samples.length < 2) return [];
    if (!lighting || typeof lighting !== "function") {
        return [{ samples, light: lighting }];
    }
    const groups = [];
    let current = [samples[0]];
    let curLight = lighting(samples[0].x, samples[0].y);
    const bucketOf = (l) => (l && Number.isFinite(l.tileLight) ? Math.round(l.tileLight * 6) : -1);
    let curBucket = bucketOf(curLight);

    for (let i = 1; i < samples.length; i++) {
        const s = samples[i];
        const l = lighting(s.x, s.y);
        const b = bucketOf(l);
        if (b !== curBucket && current.length >= 2) {
            current.push(s); // overlap vertex for seamless stroke join
            groups.push({ samples: current, light: curLight });
            current = [s];
            curLight = l;
            curBucket = b;
        } else {
            current.push(s);
        }
    }
    if (current.length >= 2) groups.push({ samples: current, light: curLight });
    return groups;
}

function path(g, points) {
    points.forEach(({ x, y }, i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
}

function offsetPath(g, samples, side, dx = 0, dy = 0) {
    for (let i = 0; i < samples.length; i++) {
        const p = samples[i];
        const x = p.x + p.nx * side + dx;
        const y = p.y + p.ny * side + dy;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
    }
}

/** Ensure we always have `{ x, y, nx, ny, angle, s }[]` samples. */
function ensureSamples(pointsOrSamples, kind, tileSize = 48) {
    if (!pointsOrSamples || pointsOrSamples.length === 0) return [];
    if (typeof pointsOrSamples[0].nx === "number" && typeof pointsOrSamples[0].s === "number") {
        return pointsOrSamples;
    }
    if (kind === "railway" || kind === "pipeline" || kind === "sea-pipe") {
        return smoothLinePath(pointsOrSamples, { kind, tileSize, stepPx: 10 });
    }
    return annotatePathSamples(pointsOrSamples);
}

/** The same point every `step` pixels along the points, with its direction. */
export function marksAlong(points, step, offset = step / 2) {
    const marks = [];
    let next = offset;
    let passed = 0;
    for (let i = 1; i < points.length; i++) {
        const [a, b] = [points[i - 1], points[i]];
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        const angle = Math.atan2(b.y - a.y, b.x - a.x);
        for (; next <= passed + length && length > 0; next += step) {
            const t = (next - passed) / length;
            marks.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle });
        }
        passed += length;
    }
    return marks;
}

/** Deterministic marks every `step` px along annotated samples. */
function sampleMarks(samples, step, offset = step / 2) {
    const total = samples[samples.length - 1]?.s ?? 0;
    const out = [];
    let idx = 1;
    for (let target = offset; target < total; target += step) {
        while (idx < samples.length - 1 && samples[idx].s < target) idx++;
        const a = samples[idx - 1];
        const b = samples[idx];
        const span = Math.max(1e-4, b.s - a.s);
        const t = Math.max(0, Math.min(1, (target - a.s) / span));
        out.push({
            x: a.x + (b.x - a.x) * t,
            y: a.y + (b.y - a.y) * t,
            nx: a.nx + (b.nx - a.nx) * t,
            ny: a.ny + (b.ny - a.ny) * t,
            angle: Math.atan2(b.y - a.y, b.x - a.x),
            s: target
        });
    }
    return out;
}

/** How far the middle of a span hangs below its ends, in px of the map: enough to see that it hangs (B49). */
export function wireSag(span) {
    return Math.min(34, span * 0.15);
}

/**
 * Draw twin overhead hanging conductors between pylon cross-arm / substation
 * gantry anchors, plus a soft sun-fading catenary ground shadow and drooping
 * severed tails on torn ends (B32). `unit` is one px of the screen in px of the map: a cable is as wide
 * as `WIRE_PX` on the screen at every zoom (B49).
 */
export function drawPowerLine(g, anchors, {
    live = true,
    highlighted = false,
    lighting = null,
    shadowGraphics = null,
    tornBefore = false,
    tornAfter = false,
    unit = 1
} = {}) {
    if (!anchors || anchors.length === 0) return;

    const drawCatenary = (target, a, b, sagPx, ox = 0, oy = 0) => {
        target.moveTo(a.x + ox, a.y + oy).quadraticCurveTo(
            (a.x + b.x) / 2 + ox,
            (a.y + b.y) / 2 + oy + sagPx,
            b.x + ox,
            b.y + oy
        );
    };

    // 1. Soft catenary shadow on the ground layer (fades to 0 at midnight)
    if (shadowGraphics && anchors.length >= 2) {
        for (let i = 1; i < anchors.length; i++) {
            const a = anchors[i - 1];
            const b = anchors[i];
            const midL = sampleLighting(lighting, (a.groundX + b.groundX) / 2, (a.groundY + b.groundY) / 2);
            const shadowAlpha = lineSunShadowAlpha(midL, 0.22);
            if (shadowAlpha <= 0.01) continue;
            const spanLen = Math.hypot(b.x - a.x, b.y - a.y);
            const sag = wireSag(spanLen) * 0.9;
            drawCatenary(shadowGraphics, a.left, b.left, sag * 0.65, 10, 16);
            drawCatenary(shadowGraphics, a.right, b.right, sag * 0.65, 10, 16);
            shadowGraphics.stroke({ width: 2.2, color: HALO, alpha: shadowAlpha, cap: "round" });
        }
    }

    // 2. Overhead steel/aluminium ACSR cables (yellow signal ONLY when highlighted)
    for (let i = 1; i < anchors.length; i++) {
        const a = anchors[i - 1];
        const b = anchors[i];
        const midL = sampleLighting(lighting, (a.x + b.x) / 2, (a.y + b.y) / 2);
        const spanLen = Math.hypot(b.x - a.x, b.y - a.y);
        const sag = wireSag(spanLen);

        const coreColor = highlighted && live
            ? shadeLineColor(0xb89624, midL)
            : shadeLineColor(live ? 0x262d35 : TORN, midL);
        const glintColor = highlighted && live
            ? SIGNAL_YELLOW
            : shadeLineColor(live ? 0x8f9ead : 0x5c636c, midL);

        // Subtle dark halo for crisp readability over grass/sand/snow without neon bloom
        drawCatenary(g, a.left, b.left, sag);
        drawCatenary(g, a.right, b.right, sag);
        g.stroke({ width: (WIRE_PX + (highlighted ? 2 : 1.2)) * unit, color: HALO, alpha: highlighted ? 0.45 : 0.25, cap: "round" });

        // Primary cable body
        drawCatenary(g, a.left, b.left, sag);
        drawCatenary(g, a.right, b.right, sag);
        g.stroke({ width: (highlighted ? 1.5 : WIRE_PX) * unit, color: coreColor, alpha: live ? 0.96 : 0.72, cap: "round" });

        // Thin upper-left metallic sheen (or signal-yellow overlay when power range / tool is active)
        drawCatenary(g, a.left, b.left, sag, -0.25 * unit, -0.35 * unit);
        drawCatenary(g, a.right, b.right, sag, -0.25 * unit, -0.35 * unit);
        g.stroke({ width: (highlighted ? 1 : 0.5) * unit, color: glintColor, alpha: highlighted ? 0.95 : 0.7, cap: "round" });
    }

    // 3. Drooping severed conductor tails hanging from surviving end pylons
    const drawTail = (anchor, dirX) => {
        const l = sampleLighting(lighting, anchor.x, anchor.y);
        const color = shadeLineColor(TORN, l);
        for (const tip of [anchor.left, anchor.right]) {
            const tx = tip.x + dirX * 9;
            const ty = tip.y + 18;
            g.moveTo(tip.x, tip.y).quadraticCurveTo(tip.x + dirX * 3, tip.y + 12, tx, ty);
            g.stroke({ width: (WIRE_PX + 1.2) * unit, color: HALO, alpha: 0.4, cap: "round" });
            g.moveTo(tip.x, tip.y).quadraticCurveTo(tip.x + dirX * 3, tip.y + 12, tx, ty);
            g.stroke({ width: WIRE_PX * unit, color, alpha: 0.9, cap: "round" });
        }
    };
    if (tornBefore && anchors[0]?.kind === "pylon") drawTail(anchors[0], -1);
    if (tornAfter && anchors[anchors.length - 1]?.kind === "pylon") drawTail(anchors[anchors.length - 1], 1);
}

/** Realistic smooth railway: bevelled ballast, embankment shadow, creosote sleepers, tie plates, and continuous offset twin steel rails. */
function drawRailway(g, pointsOrSamples, live, { lighting = null, tileSize = 48 } = {}) {
    const samples = ensureSamples(pointsOrSamples, "railway", tileSize);
    if (samples.length < 2) return;

    const groups = splitSamplesByLighting(samples, lighting);
    for (const { samples: run, light } of groups) {
        // 1. Soft embankment shadow falling down-right (fades to 0 at midnight)
        const shadowAlpha = lineSunShadowAlpha(light, 0.34);
        if (shadowAlpha > 0.01) {
            offsetPath(g, run, 0, 2.8, 3.8);
            g.stroke({ width: 35, color: HALO, alpha: shadowAlpha, join: "round", cap: "round" });
        }

        // 2. Bevelled dark gravel toe -> crushed-granite crown -> upper-left sun shoulder
        offsetPath(g, run, 0);
        g.stroke({ width: 32, color: shadeLineColor(0x36332e, light), alpha: 0.92, join: "round", cap: "round" });
        offsetPath(g, run, 0);
        g.stroke({ width: 26, color: shadeLineColor(0x57524a, light), alpha: 0.96, join: "round", cap: "round" });
        offsetPath(g, run, -4.5, -0.5, -0.5);
        g.stroke({ width: 9, color: shadeLineColor(0x6e685e, light), alpha: 0.42, join: "round", cap: "round" });
    }

    // 3. Deterministic subtle crushed-stone ballast texture ticks
    for (const m of sampleMarks(samples, 22, 11)) {
        const l = sampleLighting(lighting, m.x, m.y);
        const side = ((Math.round(m.s) % 3) - 1) * 9;
        const px = m.x + m.nx * side;
        const py = m.y + m.ny * side;
        g.moveTo(px - 2, py).lineTo(px + 2, py + 1);
        g.stroke({ width: 2.2, color: shadeLineColor(side < 0 ? 0x7a7469 : 0x2d2a26, l), alpha: 0.38, cap: "round" });
    }

    // 4. Creosote timber sleepers + shadows + cast-iron rail tie plates
    for (const m of sampleMarks(samples, 13, 6.5)) {
        const l = sampleLighting(lighting, m.x, m.y);
        const dx = m.nx * 11.5;
        const dy = m.ny * 11.5;
        // Sleeper contact shadow
        g.moveTo(m.x - dx + 1, m.y - dy + 1.5).lineTo(m.x + dx + 1, m.y + dy + 1.5);
        g.stroke({ width: 4.5, color: HALO, alpha: lineSunShadowAlpha(l, 0.38) + 0.12 });
        // Creosote timber body
        g.moveTo(m.x - dx, m.y - dy).lineTo(m.x + dx, m.y + dy);
        g.stroke({ width: 4.2, color: shadeLineColor(0x463222, l), alpha: 0.98 });
        // Subtle sun-lit top bevel
        g.moveTo(m.x - dx * 0.92 - 0.5, m.y - dy * 0.92 - 0.6).lineTo(m.x + dx * 0.92 - 0.5, m.y + dy * 0.92 - 0.6);
        g.stroke({ width: 1.4, color: shadeLineColor(0x634934, l), alpha: 0.72 });
        // Cast-iron tie plates right under both rails (±7.5 px)
        for (const rSide of [-7.5, 7.5]) {
            const tx = m.x + m.nx * rSide;
            const ty = m.y + m.ny * rSide;
            g.circle(tx, ty, 2.1).fill({ color: shadeLineColor(0x262a30, l), alpha: 0.95 });
        }
    }

    // 5. Continuous parallel twin rolled-steel rails (zero V-gaps, zero X-crossings!)
    for (const { samples: run, light } of groups) {
        for (const rSide of [-7.5, 7.5]) {
            offsetPath(g, run, rSide, 0.9, 1.2);
            g.stroke({ width: 3.4, color: shadeLineColor(0x15191f, light), alpha: 0.85, join: "round", cap: "round" });
            offsetPath(g, run, rSide);
            g.stroke({ width: 2.5, color: shadeLineColor(live ? 0x4e5763 : 0x564136, light), alpha: 0.98, join: "round", cap: "round" });
            offsetPath(g, run, rSide, -0.35, -0.45);
            g.stroke({ width: 1.05, color: shadeLineColor(live ? 0xc7d2dd : 0x7a5b49, light), alpha: live ? 0.92 : 0.72, join: "round", cap: "round" });
        }
    }
}

/** Realistic 3D cylindrical pipeline / undersea conduit with rounded elbows, saddle cradles, bolted flanges and shut-off valves. */
function drawTube(g, pointsOrSamples, live, {
    kind = "pipeline",
    width = 11,
    bodyColor = 0x5c4e43,
    litColor = 0x7e6a5a,
    specColor = 0xaa9684,
    darkColor = 0x1e1a17,
    bandColor = 0x32373e,
    valveColor = 0x8e3b2e,
    alpha = 1,
    underwater = false,
    lighting = null,
    tileSize = 48
} = {}) {
    const samples = ensureSamples(pointsOrSamples, kind, tileSize);
    if (samples.length < 2) return;

    const groups = splitSamplesByLighting(samples, lighting);

    // 1. Offset cast ground shadow (fades at night)
    if (!underwater) {
        for (const { samples: run, light } of groups) {
            const shadowAlpha = lineSunShadowAlpha(light, 0.36) * alpha;
            if (shadowAlpha <= 0.01) continue;
            offsetPath(g, run, 0, 3.5, 4.5);
            g.stroke({ width: width + 2, color: HALO, alpha: shadowAlpha, join: "round", cap: "round" });
        }
    }

    // 2. Concrete/steel saddle cradles underneath overland pipes
    if (!underwater) {
        for (const m of sampleMarks(samples, 56, 28)) {
            const l = sampleLighting(lighting, m.x, m.y);
            const dx = m.nx * (width * 0.62);
            const dy = m.ny * (width * 0.62);
            g.moveTo(m.x - dx, m.y - dy + 2.5).lineTo(m.x + dx, m.y + dy + 2.5);
            g.stroke({ width: 6, color: shadeLineColor(0x52565a, l), alpha: 0.92 * alpha, cap: "butt" });
            g.moveTo(m.x - dx, m.y - dy + 1.5).lineTo(m.x + dx, m.y + dy + 1.5);
            g.stroke({ width: 2.2, color: shadeLineColor(0x70757a, l), alpha: 0.72 * alpha, cap: "butt" });
        }
    }

    // 3. 4-band cylindrical metallic shading
    for (const { samples: run, light } of groups) {
        const cDark = shadeLineColor(darkColor, light);
        const cBody = shadeLineColor(live ? bodyColor : TORN, light);
        const cLit = shadeLineColor(live ? litColor : 0x808790, light);
        const cSpec = shadeLineColor(live ? specColor : 0x9aa2ac, light);

        offsetPath(g, run, 0);
        g.stroke({ width: width + 2.2, color: cDark, alpha: (underwater ? 0.55 : 0.92) * alpha, join: "round", cap: "round" });
        offsetPath(g, run, 0);
        g.stroke({ width, color: cBody, alpha: 0.98 * alpha, join: "round", cap: "round" });
        offsetPath(g, run, -width * 0.14, -0.4, -0.6);
        g.stroke({ width: width * 0.55, color: cLit, alpha: 0.85 * alpha, join: "round", cap: "round" });
        offsetPath(g, run, -width * 0.24, -0.6, -0.9);
        g.stroke({ width: Math.max(1.2, width * 0.2), color: cSpec, alpha: (underwater ? 0.35 : 0.62) * alpha, join: "round", cap: "round" });
    }

    // 4. Bolted steel flange collars and periodic shut-off valve handwheels
    const flanges = sampleMarks(samples, underwater ? 64 : 56, underwater ? 32 : 28);
    flanges.forEach((m, i) => {
        const l = sampleLighting(lighting, m.x, m.y);
        const dx = m.nx * (width * 0.56);
        const dy = m.ny * (width * 0.56);
        g.moveTo(m.x - dx, m.y - dy).lineTo(m.x + dx, m.y + dy);
        g.stroke({ width: underwater ? 4.5 : 5.5, color: shadeLineColor(live ? bandColor : 0x303338, l), alpha: 0.95 * alpha, cap: "butt" });
        if (!underwater && live && i % 3 === 1 && kind === "pipeline") {
            const vx = m.x + m.nx * 0.5;
            const vy = m.y - 3.5;
            g.circle(vx, vy, 4.2).fill({ color: shadeLineColor(valveColor, l), alpha: 0.95 })
                .stroke({ width: 1.2, color: shadeLineColor(0x1f1412, l), alpha: 0.95 });
            g.circle(vx, vy, 1.3).fill({ color: shadeLineColor(0x282b30, l), alpha: 0.95 });
        }
    });
}

/** What is left to see of a line under the ground: thin dashes, for its owner only. */
function drawBuried(g, points, color, lighting = null) {
    const mid = points[Math.floor(points.length / 2)] || points[0];
    const l = sampleLighting(lighting, mid.x, mid.y);
    const shaded = shadeLineColor(color, l);
    for (const [width, c, alpha] of [[5, HALO, 0.35], [2.4, shaded, 0.78]]) {
        for (let i = 1; i < points.length; i++) {
            const [a, b] = [points[i - 1], points[i]];
            for (const [x1, y1, x2, y2] of dashes(a.x, a.y, b.x, b.y, 14, 10)) g.moveTo(x1, y1).lineTo(x2, y2);
        }
        g.stroke({ width, color: c, alpha });
    }
}

const LOOKS = {
    "power-line": {
        draw: (g, points, live, opts) => {
            const fallbackAnchors = points.map((p) => ({
                kind: "pylon",
                groundX: p.x,
                groundY: p.y,
                x: p.x,
                y: p.y - 14,
                left: { x: p.x - 8, y: p.y - 14 },
                right: { x: p.x + 8, y: p.y - 14 }
            }));
            drawPowerLine(g, fallbackAnchors, { live, ...opts });
        },
        buried: 0xd4b94e
    },
    railway: { draw: drawRailway },
    pipeline: {
        draw: (g, points, live, opts) => drawTube(g, points, live, {
            kind: "pipeline",
            width: 11,
            bodyColor: 0x5c4e43,
            litColor: 0x7e6a5a,
            specColor: 0xaa9684,
            darkColor: 0x1e1a17,
            bandColor: 0x32373e,
            valveColor: 0x8e3b2e,
            ...opts
        }),
        buried: 0xb87642
    },
    "sea-pipe": {
        draw: (g, points, live, opts) => drawTube(g, points, live, {
            kind: "sea-pipe",
            width: 10,
            bodyColor: 0x4b5c66,
            litColor: 0x627782,
            specColor: 0x8ea4b0,
            darkColor: 0x18252e,
            bandColor: 0x24323d,
            alpha: 0.62,
            underwater: true,
            ...opts
        })
    },
    "sea-cable": {
        draw: (g, points, live, opts) => drawTube(g, points, live, {
            kind: "sea-cable",
            width: 6,
            bodyColor: 0x6c7252,
            litColor: 0x8c926a,
            specColor: 0xb4b88e,
            darkColor: 0x1a2630,
            bandColor: 0x24323d,
            alpha: 0.64,
            underwater: true,
            ...opts
        })
    }
};

/** One unbroken stretch of a line. */
export function drawLine(g, kind, points, { live = true, buried = false, highlighted = false, lighting = null, shadowGraphics = null, tileSize = 48 } = {}) {
    if (!points || points.length < 2) return;
    const look = LOOKS[kind];
    if (!look) return;
    if (buried) drawBuried(g, points, look.buried, lighting);
    else look.draw(g, points, live, { highlighted, lighting, shadowGraphics, tileSize });
}

/** The line the player clicked: a subtle bright edge, and arrows where goods run. `direction` is 1, -1 or 0. */
export function drawPickedLine(g, points, direction = 0) {
    const color = PIXI_COLORS["signal-select"].color;
    path(g, points);
    g.stroke({ width: 42, color, alpha: 0.18, join: "round", cap: "round" });
    if (direction === 0) return;
    for (const { x, y, angle } of marksAlong(points, 120)) {
        const a = direction > 0 ? angle : angle + Math.PI;
        const at = (forward, side) => [x + Math.cos(a) * forward - Math.sin(a) * side, y + Math.sin(a) * forward + Math.cos(a) * side];
        g.poly([at(16, 0), at(-9, -13), at(-9, 13)].flat()).fill(color).stroke({ width: 2, color: HALO });
    }
}

/** How many px of the map one px of the screen is, in steps of a tenth, so that a slow zoom draws seldom. */
export function wireUnit(scale) {
    if (!Number.isFinite(scale) || scale <= 0) return 1;
    return Math.exp(-Math.round(Math.log(scale) * 10) / 10);
}

const AIR_BAND = [[22, 0.05], [14, 0.08], [7, 0.14], [2.5, 0.3]];
const AIR_LIGHT_MS = 5200; // how long a light takes from one end to the other

/**
 * Two substations joined through the air: a soft glowing band with lights that drift along it (B49).
 * `atMs` null holds the lights still, for reduced motion.
 */
export function drawAirLink(g, a, b, atMs = null) {
    for (const [width, alpha] of AIR_BAND) {
        g.moveTo(a.x, a.y).lineTo(b.x, b.y);
        g.stroke({ width, color: 0x5eead4, alpha, cap: "round" });
    }
    for (let i = 0; i < 3; i++) {
        const part = ((i + 0.5) / 3 + (atMs === null ? 0 : atMs / AIR_LIGHT_MS)) % 1;
        const [x, y] = [a.x + (b.x - a.x) * part, a.y + (b.y - a.y) * part];
        const strength = Math.sin(Math.PI * part); // comes and goes at the ends
        for (const [radius, alpha] of [[13, 0.08], [8, 0.14], [3.5, 0.5]]) g.circle(x, y, radius).fill({ color: 0xa7f3ff, alpha: alpha * strength });
    }
}
