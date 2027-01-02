/**
 * GV27 — Unified deterministic Canvas2D dispatcher for all 21 C23 / WL01–WL20 sprites.
 */

import {
    drawBucketChain,
    drawHedge,
    drawOilSlick,
    drawPigeonBasket,
    drawPipeFire,
    drawSaplings,
    drawSignTurner,
    drawSignpost,
    drawSquadDog
} from "./twentyIdeas/natureAndLife.js";
import {
    drawBreakdown,
    drawDam,
    drawDamDebris,
    drawDamWave,
    drawMemorial,
    drawOasis,
    drawPowCamp,
    drawRepairCrew,
    drawSurrender,
    drawTideFlats,
    drawTrophy,
    drawWell
} from "./twentyIdeas/worldAndMemory.js";

export const GV27_DRAWERS = Object.freeze({
    "n-wl-pipe-fire": drawPipeFire,
    "n-wl-oil-slick": drawOilSlick,
    "n-wl-squad-dog": drawSquadDog,
    "n-wl-pigeon-basket": drawPigeonBasket,
    "n-wl-saplings": drawSaplings,
    "n-wl-hedge": drawHedge,
    "n-wl-bucket-chain": drawBucketChain,
    "n-wl-signpost": drawSignpost,
    "n-wl-sign-turner": drawSignTurner,
    "n-wl-surrender": drawSurrender,
    "n-wl-pow-camp": drawPowCamp,
    "n-wl-dam": drawDam,
    "n-wl-dam-wave": drawDamWave,
    "n-wl-dam-debris": drawDamDebris,
    "n-wl-well": drawWell,
    "n-wl-oasis": drawOasis,
    "n-wl-breakdown": drawBreakdown,
    "n-wl-repair-crew": drawRepairCrew,
    "n-wl-tide-flats": drawTideFlats,
    "n-wl-trophy": drawTrophy,
    "n-wl-memorial": drawMemorial
});

export function drawTwentyIdeasFrame(ctx, id, info) {
    const fn = GV27_DRAWERS[id];
    if (!fn) {
        throw new Error(`Unknown GV27 sprite id: ${id}`);
    }
    fn(ctx, info);
}
