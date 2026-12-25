/**
 * DS10 Production Cameo renderer (144 × 108 px, right-facing 3/4 view, no text).
 *
 * `base` layer draws a clean vertical faction enamel gradient backdrop plus the
 * 3D unit facing East (`facing = 4`, +PI/2 rad). `team` layer emits ONLY the
 * aligned unit team-colour mask so the game tints it to the player's DS03 slot.
 */

import { UNIT_SPECS } from "./unitCatalog.js";

const FACTION_BACKDROPS = Object.freeze({
    factionA: Object.freeze(["#5A6050", "#2A302A"]),
    factionB: Object.freeze(["#4B5868", "#202731"]),
    factionC: Object.freeze(["#50606F", "#242E38"])
});

/** Render a DS10 cameo frame for a given faction unit model builder. */
export function renderCameo(ctx, info, faction, role, buildMesh) {
    const { layer, width, height } = info;
    const spec = UNIT_SPECS[role];
    if (!spec) throw new Error(`Unknown unit role for cameo: ${role}`);

    if (layer === "base") {
        const [top, bot] = FACTION_BACKDROPS[faction] || FACTION_BACKDROPS.factionA;
        const grad = ctx.createLinearGradient(0, 0, 0, height);
        grad.addColorStop(0, top);
        grad.addColorStop(1, bot);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);

        // Subtle grounded floor shelf band (no scenery noise)
        ctx.fillStyle = "rgba(8, 10, 14, 0.24)";
        ctx.fillRect(0, Math.round(height * 0.72), width, height - Math.round(height * 0.72));
    }

    buildMesh(ctx, {
        layer,
        animation: "idle",
        facing: 4,
        facings: 16,
        angle: Math.PI / 2, // right-facing per DS10
        frame: 0,
        frames: 1,
        width,
        height,
        anchor: [0.5, 0.5],
        scale: spec.cameoScale,
        offsetX: -2,
        offsetY: spec.cameoOffsetY,
        shadow: layer === "base",
        outline: layer === "base"
    });
}
