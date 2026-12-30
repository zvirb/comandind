/**
 * Resolves articulated train car sprites and applies runtime half-plane split
 * masking on legacy combined `a-train` / `b-train` / `c-train` atlas sheets
 * until dedicated split 32-facing engine/carriage sprites (UR103/GV52/GV90) land.
 *
 * Leaves `art/units/a-train`, `b-train`, and `c-train` untouched on disk.
 */

import * as PIXI from "pixi.js";
import { BASE_GAME_ART, matchSpriteIds, spriteIdFor } from "../data/gameData.js";
import { headingOfFacing } from "./atlasManifest.js";

/**
 * Measured from the 168x168 legacy combined sheets (`a-train`, `b-train`,
 * `c-train`) where `anchor = [0.5, 0.58]` sits near the bottom-center of the
 * full 2-car sprite (body visual center is `(84, 85)`, ~12.4 px above anchor).
 */
const LEGACY_BODY_CENTER_PX = Object.freeze({ x: 84, y: 85 });

/**
 * Per-faction coupler seam offset along the heading vector (in px from body
 * center) separating the freight wagon (rear) from the locomotive + tender
 * (front), plus typical front/rear half centroids measured on cardinal rows.
 * Note: south-facing isometric tilt shifts the rear wagon slightly toward `-u`,
 * so `seamSouthU` keeps the wagon cut cleanly behind the tender roof.
 */
const LEGACY_SPLIT_METRICS = Object.freeze({
    "a-train": Object.freeze({ seamSideU: -7, seamSouthU: -15, seamNorthU: -2, frontSpanU: 32, rearSpanU: 20 }),
    "b-train": Object.freeze({ seamSideU: -7, seamSouthU: -11, seamNorthU: -3, frontSpanU: 30, rearSpanU: 20 }),
    "c-train": Object.freeze({ seamSideU: -7, seamSouthU: -9, seamNorthU: -4, frontSpanU: 30, rearSpanU: 20 }),
    default: Object.freeze({ seamSideU: -7, seamSouthU: -12, seamNorthU: -3, frontSpanU: 30, rearSpanU: 20 })
});

/**
 * Build candidate dedicated split sprite ids for a locomotive or carriage,
 * checking faction-specific and shared neutral variants first.
 */
export function dedicatedTrainCarSpriteIds(faction, carRole = "engine", wagonKind = "freight") {
    if (carRole === "engine") {
        return [
            spriteIdFor(faction, "train-engine"),
            spriteIdFor(faction, "train-engine", BASE_GAME_ART),
            "n-train-engine",
            "n-1950-train-engine"
        ];
    }
    const kind = wagonKind || "freight";
    const candidates = [];
    if (kind === "passenger") {
        candidates.push(
            spriteIdFor(faction, "train-passenger"),
            spriteIdFor(faction, "train-passenger", BASE_GAME_ART),
            "n-train-passenger",
            "n-1950-train-passenger"
        );
    } else if (kind && kind !== "wagon") {
        candidates.push(
            spriteIdFor(faction, `train-${kind}`),
            spriteIdFor(faction, `train-${kind}`, BASE_GAME_ART),
            `n-train-${kind}`,
            `n-1950-train-${kind}`
        );
    }
    candidates.push(
        spriteIdFor(faction, "train-wagon"),
        spriteIdFor(faction, "train-wagon", BASE_GAME_ART),
        "n-train-wagon",
        "n-1950-train-wagon"
    );
    return [...new Set(candidates)];
}

/**
 * Resolve the best available sprite id for a rail car.
 * Returns `{ spriteId, mode: "dedicated" | "split-half", half: "front" | "rear" | null }`.
 */
export function resolveTrainCarSprite(faction, carRole = "engine", wagonKind = "freight", hasSpriteConfig = () => false, unitDef = null) {
    const check = typeof hasSpriteConfig === "function" ? hasSpriteConfig : () => false;
    const dedicated = dedicatedTrainCarSpriteIds(faction, carRole, wagonKind).find((id) => Boolean(check(id)));
    if (dedicated) {
        return { spriteId: dedicated, mode: "dedicated", half: null };
    }
    const fallback = matchSpriteIds(faction, "train", unitDef).find((id) => Boolean(check(id))) ?? null;
    if (!fallback) {
        return { spriteId: null, mode: "none", half: null };
    }
    return {
        spriteId: fallback,
        mode: "split-half",
        half: carRole === "engine" ? "front" : "rear"
    };
}

/** Compute the anchor & half-plane cut geometry for a split legacy train sprite facing `facing`. */
export function computeSplitCarMaskGeometry(spriteDef, spriteId, half, facing) {
    const size = Array.isArray(spriteDef?.size) ? spriteDef.size : [168, 168];
    const [cw, ch] = size;
    const scaleX = cw / 168;
    const scaleY = ch / 168;
    const facings = spriteDef?.facings ?? 16;
    const theta = headingOfFacing(facing, facings);
    const ux = Math.cos(theta);
    const uy = Math.sin(theta);
    const px = -uy;
    const py = ux;

    const metrics = LEGACY_SPLIT_METRICS[spriteId] ?? LEGACY_SPLIT_METRICS.default;
    const bodyCx = LEGACY_BODY_CENTER_PX.x * scaleX;
    const bodyCy = LEGACY_BODY_CENTER_PX.y * scaleY;

    // Smoothly interpolate seam offset across 16 isometric facings (`uy = +1` south, `uy = -1` north, `uy = 0` east/west)
    const isoScale = 0.5 * (scaleX + scaleY);
    const nsBlend = uy >= 0 ? (uy * (metrics.seamSouthU - metrics.seamSideU)) : (-uy * (metrics.seamNorthU - metrics.seamSideU));
    const seamOffsetU = (metrics.seamSideU + nsBlend) * isoScale;
    const halfOffsetU = seamOffsetU + (half === "front" ? metrics.frontSpanU : -metrics.rearSpanU) * isoScale;

    // Target pixel inside the sprite cell that should sit on the car entity's world (x, y)
    const targetX = bodyCx + ux * halfOffsetU;
    const targetY = bodyCy + uy * halfOffsetU;

    // Normalized anchor coordinates
    const anchorX = targetX / cw;
    const anchorY = targetY / ch;

    // Seam point relative to the shifted anchor (in local unscaled sprite pixels)
    const seamRelX = (bodyCx + ux * seamOffsetU) - targetX;
    const seamRelY = (bodyCy + uy * seamOffsetU) - targetY;

    // Half-plane polygon covering strictly the active half from the seam outward
    const reach = Math.max(cw, ch) * 1.5;
    const sign = half === "front" ? 1 : -1;
    const poly = [
        seamRelX - px * reach, seamRelY - py * reach,
        seamRelX + px * reach, seamRelY + py * reach,
        seamRelX + px * reach + ux * sign * reach, seamRelY + py * reach + uy * sign * reach,
        seamRelX - px * reach + ux * sign * reach, seamRelY - py * reach + uy * sign * reach
    ];

    return {
        anchorX,
        anchorY,
        seamRelX,
        seamRelY,
        theta,
        poly
    };
}

/**
 * Configure (or update on facing change) a child `PIXI.Graphics` half-plane
 * mask on a legacy combined `AtlasSprite` so it renders only the locomotive
 * (`"front"`) or only the carriage (`"rear"`), centered on its own entity.
 */
export function applySplitTrainCarMask(sprite, half, spriteId = null, facingOverride = null) {
    if (!sprite || (half !== "front" && half !== "rear")) return false;
    const def = sprite.spriteDef;
    const facing = Number.isInteger(facingOverride) ? facingOverride : (sprite.facing ?? 0);
    const id = spriteId ?? sprite._trainSpriteId ?? "default";

    sprite._trainCarHalf = half;
    sprite._trainSpriteId = id;
    if (sprite._trainMaskFacing === facing && sprite._carHalfMask && sprite.mask === sprite._carHalfMask) {
        return true;
    }

    const geom = computeSplitCarMaskGeometry(def, id, half, facing);
    if (sprite.anchor?.set) {
        sprite.anchor.set(geom.anchorX, geom.anchorY);
    }
    if (sprite.teamLayer?.anchor?.copyFrom && sprite.anchor) {
        sprite.teamLayer.anchor.copyFrom(sprite.anchor);
    }

    if (typeof PIXI?.Graphics === "function") {
        let mask = sprite._carHalfMask;
        if (!mask) {
            mask = new PIXI.Graphics();
            mask.label = `train-car-mask-${half}`;
            mask.eventMode = "none";
            sprite.allowChildren = true;
            sprite.addChild(mask);
            sprite._carHalfMask = mask;
        }
        mask.clear();
        mask.poly(geom.poly).fill({ color: 0xffffff, alpha: 1 });
        sprite.mask = mask;
    }

    sprite._trainMaskFacing = facing;
    return true;
}

/** Install a lightweight wrapper on `sprite.setHeading` so split masks follow facing changes automatically. */
export function attachSplitTrainCarMask(sprite, half, spriteId = null) {
    if (!sprite || (half !== "front" && half !== "rear")) return sprite;
    applySplitTrainCarMask(sprite, half, spriteId, sprite.facing ?? 0);
    if (!sprite._splitMaskHooked && typeof sprite.setHeading === "function") {
        sprite._splitMaskHooked = true;
        const baseSetHeading = sprite.setHeading.bind(sprite);
        sprite.setHeading = (rotation) => {
            const prevFacing = sprite.facing;
            baseSetHeading(rotation);
            if (sprite.facing !== prevFacing || sprite._trainMaskFacing !== sprite.facing) {
                applySplitTrainCarMask(sprite, sprite._trainCarHalf, sprite._trainSpriteId, sprite.facing);
            }
        };
    }
    return sprite;
}
