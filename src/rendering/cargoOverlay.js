/**
 * Visible cargo load & working-tool overlay descriptor and drawer (EC36 Do #4 & #5).
 *
 * Draws the load as a layer above the vehicle in 4 visible steps (plus empty = hidden),
 * alongside the tipping bed angle, hose, or mine-bucket indicator. Used by PixiJS
 * renderers and the EC36 Canvas2D trip GIF generator.
 */

import {
    CARGO_HOLD_CATALOG,
    CARGO_LOAD_COLORS,
    CARGO_STEPS,
    TIP_PHASES,
    computeFillLevel
} from "../ecs/economy/cargoSteps.js";

/**
 * Pure deterministic description of the cargo/tool overlay to draw above a vehicle.
 */
export function describeCargoOverlay({
    unitType = "mine-truck",
    cargoType = null,
    currentLoad = 0,
    maxCapacity = 1,
    step = CARGO_STEPS.LEAVING,
    tipPhase = TIP_PHASES.CLOSED,
    tipAngle = 0
} = {}) {
    const spec = CARGO_HOLD_CATALOG[unitType] ?? null;
    const fillLevel = computeFillLevel(currentLoad, maxCapacity);
    const toolLayer = spec?.toolLayer ?? "tipper";
    const resolvedCargo = cargoType ?? spec?.cargoKinds?.[0] ?? "steel";
    const color = CARGO_LOAD_COLORS[resolvedCargo] ?? "#9E5A3C";
    const isWorking = step === CARGO_STEPS.FILLING || step === CARGO_STEPS.EMPTYING;
    return {
        visible: fillLevel > 0 || isWorking || tipAngle > 0,
        fillLevel,
        cargoType: resolvedCargo,
        color,
        tipPhase,
        tipAngle: Math.max(0, Math.min(1, Number(tipAngle) || 0)),
        toolLayer,
        bucketDrop: step === CARGO_STEPS.FILLING && (toolLayer === "tipper" || toolLayer === "scoop"),
        hoseActive: isWorking && toolLayer === "hose"
    };
}

/**
 * Draw the cargo load & working-tool overlay onto a Canvas2D-compatible context.
 * Works identically as a crisp stand-in wherever bespoke 3D load sprites are absent.
 */
export function drawCargoOverlay(ctx, desc, { x = 0, y = 0, rotation = 0, size = 48 } = {}) {
    if (!ctx || !desc || !desc.visible) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);

    const w = size * 0.56;
    const h = size * 0.34;
    const bedShift = -desc.tipAngle * (size * 0.14);

    // Draw rising 4-step cargo load layer (empty = hidden)
    if (desc.fillLevel > 0) {
        const frac = desc.fillLevel / 4;
        if (desc.toolLayer === "hose") {
            // Side sight-gauge fill level for liquid tankers & barges
            ctx.fillStyle = "#1c2228";
            ctx.fillRect(-w * 0.45, -h * 0.42, w * 0.9, h * 0.84);
            ctx.fillStyle = desc.color;
            ctx.fillRect(-w * 0.41, -h * 0.36, w * 0.82 * frac, h * 0.72);
            ctx.strokeStyle = "#d0d7de";
            ctx.lineWidth = 1;
            ctx.strokeRect(-w * 0.45, -h * 0.42, w * 0.9, h * 0.84);
        } else {
            // Tipping/open bed cargo heap (4 rising steps)
            const loadW = w * (0.45 + 0.55 * frac);
            const loadH = h * (0.45 + 0.55 * frac);
            ctx.fillStyle = desc.color;
            ctx.fillRect(bedShift - loadW * 0.5, -loadH * 0.5, loadW, loadH);
            // Subtle darker top highlight rim so load reads on dark & light hulls
            ctx.strokeStyle = "rgba(255,255,255,0.35)";
            ctx.lineWidth = 1;
            ctx.strokeRect(bedShift - loadW * 0.5, -loadH * 0.5, loadW, loadH);
        }
    }

    // Active hose line for tankers/barges/supply trucks
    if (desc.hoseActive) {
        ctx.strokeStyle = "#1f252b";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, h * 0.4);
        ctx.quadraticCurveTo(size * 0.25, h * 0.95, size * 0.52, h * 0.65);
        ctx.stroke();
    }

    // Active bucket / scoop indicator when filling
    if (desc.bucketDrop) {
        ctx.fillStyle = "#d29922";
        ctx.fillRect(-size * 0.14, -h * 0.95, size * 0.28, size * 0.16);
        ctx.strokeStyle = "#1c2128";
        ctx.lineWidth = 1;
        ctx.strokeRect(-size * 0.14, -h * 0.95, size * 0.28, size * 0.16);
    }

    ctx.restore();
}
