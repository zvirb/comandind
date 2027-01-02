/**
 * GV28 — Unified deterministic Canvas2D dispatcher for all 20 PL01–PL12
 * pollution & cleanup sprite sheets (each with polluted & clean states).
 */

import {
    drawCoughingAdult,
    drawFamilySuitcases,
    drawHandOnWall,
    drawMaskedWalker,
    drawShutters,
    drawWaitingRoom,
    drawWashingLine
} from "./pollution/peopleAndTown.js";
import {
    drawFilterUnit,
    drawInspector,
    drawMeasuringPost,
    drawParkedVehicleRust,
    drawStoneFigure,
    drawTallChimney,
    drawTreesDecline
} from "./pollution/cleanupAndNature.js";
import {
    drawBeachCleanup,
    drawColouredRiver,
    drawDeadFish,
    drawFloatingBarrier,
    drawGreatSmog,
    drawPollOilSlick
} from "./pollution/waterAndAtmosphere.js";

export const GV28_DRAWERS = Object.freeze({
    "n-poll-masked-walker": drawMaskedWalker,
    "n-poll-coughing-adult": drawCoughingAdult,
    "n-poll-hand-on-wall": drawHandOnWall,
    "n-poll-washing-line": drawWashingLine,
    "n-poll-shutters": drawShutters,
    "n-poll-waiting-room": drawWaitingRoom,
    "n-poll-family-suitcases": drawFamilySuitcases,
    "n-poll-filter-unit": drawFilterUnit,
    "n-poll-tall-chimney": drawTallChimney,
    "n-poll-measuring-post": drawMeasuringPost,
    "n-poll-inspector": drawInspector,
    "n-poll-trees-decline": drawTreesDecline,
    "n-poll-stone-figure": drawStoneFigure,
    "n-poll-parked-vehicle-rust": drawParkedVehicleRust,
    "n-poll-coloured-river": drawColouredRiver,
    "n-poll-oil-slick": drawPollOilSlick,
    "n-poll-dead-fish": drawDeadFish,
    "n-poll-floating-barrier": drawFloatingBarrier,
    "n-poll-beach-cleanup": drawBeachCleanup,
    "n-poll-great-smog": drawGreatSmog
});

export function drawPollutionFrame(ctx, id, info) {
    const fn = GV28_DRAWERS[id];
    if (!fn) {
        throw new Error(`Unknown GV28 sprite id: ${id}`);
    }
    fn(ctx, info);
}
