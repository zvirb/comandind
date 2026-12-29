/**
 * Ground touched by Cherenkovite / Blueglass crystal (M22).
 *
 * Stores visual taint in `GroundState` channel 3 (`crystal`, 0..255):
 *   - 0        : NONE (clean ground)
 *   - 1..89    : GREY_BRITTLE (brittle grey grass/soil; pre-spread warning starts here)
 *   - 90..174  : FAINT_VEINS (thin cyan-blue mineral veins threading through earth)
 *   - 175..255 : DEEP_BLUEGLASS (dense veined earth under mature/rich crystal fields)
 *
 * Pure cosmetic simulation: never blocks passability or building placement,
 * never slows units, and never damages units or walls (`CrystalHazardSystem`
 * reads live crystal nodes). Uses module-scope math bindings and literal
 * `TERRAIN` ids to avoid circular TDZ imports with `TileMap.js`.
 *
 * Pure deterministic module: zero DOM, PIXI, wall-clock timers, or Math.random.
 */

import { canChannelMarkTerrain, GROUND_BLOCK_MASK, GROUND_BLOCK_SHIFT, GROUND_CHANNEL_INDEX } from "./GroundState.js";

const mFloor = Math.floor;
const mCeil = Math.ceil;
const mRound = Math.round;
const mMin = Math.min;
const mMax = Math.max;
const mHypot = Math.hypot;
const mPow = Math.pow;
const mImul = Math.imul;
const CH_CRYSTAL = GROUND_CHANNEL_INDEX.crystal;
const CH_BURNT = GROUND_CHANNEL_INDEX.burnt;

export const CRYSTAL_GROUND_STAGES = Object.freeze({
    NONE: 0,
    GREY_BRITTLE: 1,
    FAINT_VEINS: 2,
    DEEP_BLUEGLASS: 3
});

export const CRYSTAL_FAINT_VEINS_MIN = 90;
export const CRYSTAL_DEEP_VEINS_MIN = 175;
export const CRYSTAL_MAX_REACH_TILES = 3;

export const DEFAULT_CRYSTAL_GROUND_RULES = Object.freeze({
    maxReachTiles: 3,
    growToFullSeconds: 90,
    recoverySeconds: 600,
    initialFieldShare: 0.78,
    spreadWarningMax: 76,
    burntRecoveryBoost: 1.3
});

function mergeRules(rules) {
    return rules && typeof rules === "object"
        ? { ...DEFAULT_CRYSTAL_GROUND_RULES, ...rules }
        : DEFAULT_CRYSTAL_GROUND_RULES;
}

function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
}

/** Deterministic 0..1023 roll per tile and step for fractional integer transitions. */
function stepRoll1024(tx, ty, stepSeq, salt) {
    let h = mImul(tx, 374761393) ^ mImul(ty, 668265263) ^ mImul(stepSeq | 0, 2147483647) ^ mImul(salt, 1274126177);
    h = mImul(h ^ (h >>> 13), 1274126177);
    h = h ^ (h >>> 16);
    return h & 1023;
}

/** Map a raw 0..255 `crystal` value to its visual blight stage. */
export function getCrystalGroundStage(value) {
    if (!(value > 0)) return CRYSTAL_GROUND_STAGES.NONE;
    if (value >= CRYSTAL_DEEP_VEINS_MIN) return CRYSTAL_GROUND_STAGES.DEEP_BLUEGLASS;
    if (value >= CRYSTAL_FAINT_VEINS_MIN) return CRYSTAL_GROUND_STAGES.FAINT_VEINS;
    return CRYSTAL_GROUND_STAGES.GREY_BRITTLE;
}

/** Compute halo reach (tiles, up to `maxReachTiles`) and center intensity for a node density (`0..1`). */
export function computeCrystalNodeHalo(density, { rich = false, rules = DEFAULT_CRYSTAL_GROUND_RULES } = {}) {
    const d = clamp(Number(density) || 0, 0, 1);
    if (d <= 0) return { reachTiles: 0, centerTarget: 0 };
    const cfg = mergeRules(rules);
    const eff = mMin(1, d * (rich ? 1.15 : 1.0));
    const maxR = mMax(1, Number(cfg.maxReachTiles) || CRYSTAL_MAX_REACH_TILES);
    const reachTiles = mMin(maxR, 0.85 + (maxR - 0.85) * eff);
    const centerTarget = mRound(clamp(120 + 135 * eff, 1, 255));
    return { reachTiles, centerTarget };
}

/** Compute equilibrium `crystal` target at `distTiles` from a crystal source node. */
export function computeCrystalTargetAtDistance(distTiles, halo) {
    if (!halo || !(halo.centerTarget > 0) || !(halo.reachTiles > 0)) return 0;
    if (distTiles > halo.reachTiles + 1e-6) return 0;
    if (distTiles <= 0.05) return halo.centerTarget;
    const falloff = mPow(mMax(0, 1 - distTiles / (halo.reachTiles + 0.35)), 1.25);
    return mRound(clamp(halo.centerTarget * 0.92 * falloff, 0, 240));
}

/**
 * Extract active crystal sources `{ tx, ty, density, rich }` from `world.resourceFieldSystem`
 * (O(crystal nodes)) or fall back to scanning `world.entities`.
 */
export function collectWorldCrystalSources(tileMap, world) {
    if (!tileMap || !world) return [];
    const ts = mMax(1, tileMap.tileSize || 48);
    const invTs = 1 / ts;
    const out = [];
    const fieldEntries = world.resourceFieldSystem?.nodeEntries;
    if (fieldEntries && typeof fieldEntries.values === "function") {
        for (const entry of fieldEntries.values()) {
            const { entity, node, pos } = entry || {};
            if (!entity?.active || !node || !pos || node.resourceType !== "crystal") continue;
            if (!(node.currentAmount > 0) || !(node.maxAmount > 0)) continue;
            out.push({
                tx: mFloor(pos.x * invTs),
                ty: mFloor(pos.y * invTs),
                density: clamp(node.currentAmount / node.maxAmount, 0, 1),
                rich: Boolean(node.rich)
            });
        }
        return out;
    }
    if (world.entities) {
        for (const entity of world.entities) {
            if (!entity?.active || entity.destroyed || !entity.components) continue;
            const node = entity.components.get("ResourceNodeComponent");
            if (!node || node.resourceType !== "crystal" || !(node.currentAmount > 0) || !(node.maxAmount > 0)) continue;
            const pos = entity.components.get("TransformComponent");
            if (!pos) continue;
            out.push({
                tx: mFloor(pos.x * invTs),
                ty: mFloor(pos.y * invTs),
                density: clamp(node.currentAmount / node.maxAmount, 0, 1),
                rich: Boolean(node.rich)
            });
        }
    }
    return out;
}

/** Build `Map<tileIndex, targetCrystalValue>` for all markable tiles touched by `sources` and `warnedTiles`. */
export function buildCrystalEquilibriumTargets(tileMap, sources = [], {
    rules = DEFAULT_CRYSTAL_GROUND_RULES,
    warnedTiles = null
} = {}) {
    const targets = new Map();
    if (!tileMap || !tileMap.terrain) return targets;
    const cfg = mergeRules(rules);
    const w = tileMap.width;
    const h = tileMap.height;
    const terrain = tileMap.terrain;

    const record = (tx, ty, val) => {
        if (tx < 0 || ty < 0 || tx >= w || ty >= h || val <= 0) return;
        const idx = ty * w + tx;
        if (!canChannelMarkTerrain(terrain[idx], CH_CRYSTAL)) return;
        const prev = targets.get(idx) || 0;
        if (val > prev) targets.set(idx, val);
    };

    for (let i = 0; i < sources.length; i++) {
        const src = sources[i];
        if (!src) continue;
        const halo = computeCrystalNodeHalo(src.density, { rich: src.rich, rules: cfg });
        if (halo.centerTarget <= 0 || halo.reachTiles <= 0) continue;
        const rInt = mCeil(halo.reachTiles);
        const minX = mMax(0, src.tx - rInt);
        const maxX = mMin(w - 1, src.tx + rInt);
        const minY = mMax(0, src.ty - rInt);
        const maxY = mMin(h - 1, src.ty + rInt);
        for (let ty = minY; ty <= maxY; ty++) {
            const dy = ty - src.ty;
            for (let tx = minX; tx <= maxX; tx++) {
                const dist = mHypot(tx - src.tx, dy);
                const val = computeCrystalTargetAtDistance(dist, halo);
                if (val > 0) record(tx, ty, val);
            }
        }
    }

    if (warnedTiles && typeof warnedTiles.entries === "function") {
        for (const [idx, val] of warnedTiles.entries()) {
            if (!(val > 0)) continue;
            const tx = idx % w;
            const ty = (idx / w) | 0;
            record(tx, ty, mMin(255, mRound(val)));
        }
    }
    return targets;
}

/** Pre-seed crystal-touched ground beneath pre-existing map crystal fields at match start / grow. */
export function seedInitialCrystalGround(tileMap, sourcesOrWorld = null, {
    share = undefined,
    rules = DEFAULT_CRYSTAL_GROUND_RULES
} = {}) {
    const ground = tileMap?.ground;
    if (!ground) return 0;
    const cfg = mergeRules(rules);
    const sources = Array.isArray(sourcesOrWorld)
        ? sourcesOrWorld
        : collectWorldCrystalSources(tileMap, sourcesOrWorld);
    if (sources.length === 0) return 0;
    const s = clamp(share !== undefined ? Number(share) : cfg.initialFieldShare, 0, 1);
    const targets = buildCrystalEquilibriumTargets(tileMap, sources, { rules: cfg });
    const w = tileMap.width;
    let marked = 0;
    for (const [idx, target] of targets.entries()) {
        const tx = idx % w;
        const ty = (idx / w) | 0;
        const nextVal = mMax(ground.getCrystal(tx, ty), mRound(target * s));
        if (nextVal > 0 && ground.setCrystal(tx, ty, nextVal)) marked++;
    }
    return marked;
}

/**
 * Warn a ground tile before crystal spreads onto it (`BlossomTreeComponent` and `EC29`).
 * Raises `crystal` into `GREY_BRITTLE` (`12..spreadWarningMax`) and lightly touches
 * cardinal neighbors once warning progress reaches `0.6`.
 */
export function applyCrystalSpreadWarning(tileMap, tx, ty, {
    progress = 1,
    rules = DEFAULT_CRYSTAL_GROUND_RULES
} = {}) {
    const ground = tileMap?.ground;
    if (!ground || !Number.isInteger(tx) || !Number.isInteger(ty)) return 0;
    const cfg = mergeRules(rules);
    const p = clamp(Number(progress) || 0, 0.15, 1);
    const target = mRound(clamp(p * cfg.spreadWarningMax, 1, cfg.spreadWarningMax));
    let changed = 0;
    const cur = ground.getCrystal(tx, ty);
    if (target > cur && ground.setCrystal(tx, ty, target)) changed++;
    if (p >= 0.6) {
        const skirt = mRound(target * 0.35);
        if (skirt > 0) {
            const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
            for (let i = 0; i < 4; i++) {
                const nx = tx + dirs[i][0];
                const ny = ty + dirs[i][1];
                if (skirt > ground.getCrystal(nx, ny) && ground.setCrystal(nx, ny, skirt)) {
                    changed++;
                }
            }
        }
    }
    return changed;
}

function applyRadialCrystalMark(tileMap, worldX, worldY, { radiusTiles, intensity, tileSize }) {
    const ground = tileMap?.ground;
    if (!ground || !(radiusTiles > 0) || !(intensity > 0)) return 0;
    const w = tileMap.width;
    const h = tileMap.height;
    const invTs = 1 / mMax(1, tileSize);
    const cx = worldX * invTs;
    const cy = worldY * invTs;
    const minX = mMax(0, mFloor(cx - radiusTiles));
    const maxX = mMin(w - 1, mCeil(cx + radiusTiles));
    const minY = mMax(0, mFloor(cy - radiusTiles));
    const maxY = mMin(h - 1, mCeil(cy + radiusTiles));
    let marked = 0;
    for (let ty = minY; ty <= maxY; ty++) {
        for (let tx = minX; tx <= maxX; tx++) {
            const dist = mHypot((tx + 0.5) - cx, (ty + 0.5) - cy);
            if (dist > radiusTiles + 0.001) continue;
            const share = dist <= 0.55
                ? 1.0
                : mMax(0.22, 1 - 0.78 * ((dist - 0.55) / mMax(0.25, radiusTiles - 0.55)));
            const val = mRound(clamp(intensity * share, 1, 255));
            if (val > ground.getCrystal(tx, ty) && ground.setCrystal(tx, ty, val)) {
                marked++;
            }
        }
    }
    return marked;
}

/** Hook for GEC Splinter Missile crystal patches (`AB22`). */
export function applySplinterPatchGroundMark(tileMap, worldX, worldY, {
    radiusTiles = 1.4,
    intensity = 185,
    tileSize = tileMap?.tileSize || 48
} = {}) {
    return applyRadialCrystalMark(tileMap, worldX, worldY, { radiusTiles, intensity, tileSize });
}

/** Hook for NALF Crystal Gas Rocket taint (`C10`). */
export function applyCrystalGasGroundMark(tileMap, worldX, worldY, {
    radiusTiles = 2.6,
    intensity = 115,
    tileSize = tileMap?.tileSize || 48
} = {}) {
    return applyRadialCrystalMark(tileMap, worldX, worldY, { radiusTiles, intensity, tileSize });
}

/** Hook for chemical mortar residue, catalyst sprayer residue, and organic blooms (`AB10`/`AB11`/`AB33`). */
export function applyCrystalResidueGroundMark(tileMap, worldX, worldY, {
    radiusTiles = 1.2,
    intensity = 110,
    tileSize = tileMap?.tileSize || 48
} = {}) {
    return applyRadialCrystalMark(tileMap, worldX, worldY, { radiusTiles, intensity, tileSize });
}

/**
 * Advance crystal ground blight growth and symmetrical edge-inward recovery (~10 min).
 * Uses `ground.step({ maxBlocks, visitor })` so recovery scales across large maps.
 */
export function stepCrystalGround(tileMap, deltaSeconds, {
    world = null,
    sources = null,
    warnedTiles = null,
    stepSeq = 0,
    maxBlocks = undefined,
    rules = DEFAULT_CRYSTAL_GROUND_RULES
} = {}) {
    const ground = tileMap?.ground;
    if (!ground) return 0;
    const dt = Number(deltaSeconds) || 0;
    if (dt <= 0) return 0;

    const cfg = mergeRules(rules);
    const w = tileMap.width;
    const h = tileMap.height;
    const resolvedSources = sources ?? collectWorldCrystalSources(tileMap, world);
    const resolvedWarned = warnedTiles ?? world?.resourceFieldSystem?.warnedSpreadTiles ?? null;
    const targets = buildCrystalEquilibriumTargets(tileMap, resolvedSources, {
        rules: cfg,
        warnedTiles: resolvedWarned
    });

    // 1. Growth pass toward active crystal equilibrium targets.
    const growBaseRate = 255 / mMax(1, cfg.growToFullSeconds);
    for (const [idx, target] of targets.entries()) {
        const tx = idx % w;
        const ty = (idx / w) | 0;
        const cur = ground.getCrystal(tx, ty);
        if (cur >= target) continue;
        const rate = growBaseRate * (0.45 + 0.55 * (target / 255));
        const expected = rate * dt;
        const whole = mFloor(expected);
        const frac = expected - whole;
        const inc = whole + (stepRoll1024(tx, ty, stepSeq, 409) < frac * 1024 ? 1 : 0);
        if (inc > 0) {
            ground.setCrystal(tx, ty, mMin(target, cur + inc));
        }
    }

    // 2. Symmetrical edge-inward recovery pass over allocated blocks.
    if (ground.blockCount === 0) return 0;
    const limit = maxBlocks !== undefined
        ? mMin(ground.blockCount, mMax(1, Math.trunc(maxBlocks)))
        : mMin(ground.blockCount, ground.maxBlocksPerStep || 4);
    const blockDt = dt * (ground.blockCount / limit);
    const recoverBaseRate = 255 / mMax(1, cfg.recoverySeconds);
    const crystalOffset = CH_CRYSTAL << 10;
    const burntOffset = CH_BURNT << 10;

    return ground.step({
        maxBlocks: limit,
        cursorKey: "crystal",
        wetDecay: 0,
        burntDecay: 0,
        shelledDecay: 0,
        crystalDecay: 0,
        wornDecay: 0,
        visitor: (block) => {
            if (block.channelCounts[CH_CRYSTAL] === 0) return;
            const data = block.data;
            // Snapshot channel before writes so edge-inward decay is strictly symmetric.
            const snap = data.slice(crystalOffset, crystalOffset + 1024);
            const baseTx = block.bx << GROUND_BLOCK_SHIFT;
            const baseTy = block.by << GROUND_BLOCK_SHIFT;
            const readPre = (nx, ny) => {
                if (nx < 0 || ny < 0 || nx >= w || ny >= h) return 0;
                const lx = nx - baseTx;
                const ly = ny - baseTy;
                if (lx >= 0 && lx < 32 && ly >= 0 && ly < 32) {
                    return snap[(ly << GROUND_BLOCK_SHIFT) | lx];
                }
                return ground.getCrystal(nx, ny);
            };

            for (let i = 0; i < 1024; i++) {
                const cur = snap[i];
                if (cur === 0) continue;
                const tx = baseTx + (i & GROUND_BLOCK_MASK);
                const ty = baseTy + (i >> GROUND_BLOCK_SHIFT);
                if (tx >= w || ty >= h) continue;
                const target = targets.get(ty * w + tx) || 0;
                if (cur <= target) continue;

                const cleanThresh = mFloor(cur * 0.55);
                let cleanCardinals = 0;
                if (readPre(tx - 1, ty) <= cleanThresh) cleanCardinals++;
                if (readPre(tx + 1, ty) <= cleanThresh) cleanCardinals++;
                if (readPre(tx, ty - 1) <= cleanThresh) cleanCardinals++;
                if (readPre(tx, ty + 1) <= cleanThresh) cleanCardinals++;

                const edgeFactor = cleanCardinals === 0 ? 0.42 : (0.92 + 0.32 * cleanCardinals);
                const burnFactor = data[burntOffset | i] >= 100 ? cfg.burntRecoveryBoost : 1.0;
                const expected = recoverBaseRate * edgeFactor * burnFactor * blockDt;
                const whole = mFloor(expected);
                const frac = expected - whole;
                const dec = whole + (stepRoll1024(tx, ty, stepSeq, 733) < frac * 1024 ? 1 : 0);
                if (dec > 0) {
                    ground.setCrystal(tx, ty, mMax(target, cur - dec));
                    if (block.nonZero === 0) return;
                }
            }
        }
    });
}
