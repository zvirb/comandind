/**
 * GV73 dispatcher routing `art/shared/n-flood-*\/draw.js` calls to the
 * deterministic procedural generators in `./flood/`.
 */

import {
    drawFloodEdgeMask,
    drawFloodRipple,
    drawFloodRiver,
    drawFloodWaterTile,
    drawFloodWavefront
} from "./flood/drawWater.js";
import {
    drawFloodBuilding,
    drawFloodDebris,
    drawFloodDike,
    drawFloodDrain,
    drawFloodRoofWaver
} from "./flood/drawProps.js";

const HANDLERS = {
    "n-flood-water": drawFloodWaterTile,
    "n-flood-edge": drawFloodEdgeMask,
    "n-flood-ripples": drawFloodRipple,
    "n-flood-river": drawFloodRiver,
    "n-flood-wavefront": drawFloodWavefront,
    "n-flood-debris": drawFloodDebris,
    "n-flood-drain": drawFloodDrain,
    "n-flood-roof-wavers": drawFloodRoofWaver,
    "n-flood-building": drawFloodBuilding,
    "n-flood-dike": drawFloodDike
};

export function drawFloodFrame(ctx, id, info) {
    const fn = HANDLERS[id];
    if (!fn) {
        throw new Error(`Unknown GV73 flood sprite id: ${id}`);
    }
    fn(ctx, info);
}
