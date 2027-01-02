/**
 * Pure memory, drawing resolution, pool limits, frame-rate cadence, and setup
 * warning rules for playing a match on a phone (P11 / DS30).
 *
 * No DOM, CSS, or PixiJS imports so every rule is unit-tested in Node.
 */

import { FULL_PICTURE_SET, PICTURE_SETS, pictureSet, resolvePictureSet } from "./pictureSets.js";

export const WEAK_PHONE_MAX_MEMORY_GB = 4;
export const PHONE_MAX_DPR = 2;
export const WEAK_PHONE_MAX_DPR = 1.5;
export const PHONE_TARGET_FPS = 30;
export const PHONE_LOW_FPS_THRESHOLD = 28;
export const PHONE_LOW_FPS_DURATION_MS = 10_000;
export const PHONE_RECOMMENDED_MAX_SIDES = 4;
export const PHONE_RECOMMENDED_MAX_MAP_TILES = 256;

export const PICTURE_SET_CHOICES = Object.freeze(["auto", ...PICTURE_SETS.map((s) => s.id)]);

/** Read `navigator.deviceMemory` in GB when reported as a positive number, else null. */
export function readDeviceMemoryGb(win = typeof window !== "undefined" ? window : null) {
    const raw = Number(win?.navigator?.deviceMemory);
    return Number.isFinite(raw) && raw > 0 ? raw : null;
}

/** True when on a phone layout whose reported memory is 4 GB or less. */
export function isWeakPhone({ layout = "computer", deviceMemory = null } = {}) {
    if (layout !== "phone") return false;
    const mem = Number(deviceMemory);
    return Number.isFinite(mem) && mem > 0 && mem <= WEAK_PHONE_MAX_MEMORY_GB;
}

/** Default P06 picture set for a device: Low on phones, Very low at <= 4 GB, Ultra elsewhere. */
export function defaultPictureSetForDevice({ layout = "computer", deviceMemory = null } = {}) {
    if (layout !== "phone") return FULL_PICTURE_SET;
    return isWeakPhone({ layout, deviceMemory }) ? "very-low" : "low";
}

/**
 * Resolve the active P06 picture set from URL override (`?pictures=`),
 * saved display setting (`"auto"` or explicit set id), and device profile.
 */
export function resolveEffectivePictureSet({
    urlPictureSet = null,
    settingPictureSet = "auto",
    layout = "computer",
    deviceMemory = null
} = {}) {
    if (typeof urlPictureSet === "string" && urlPictureSet.trim()) {
        const wish = urlPictureSet.trim().toLowerCase().replace(/[\s_]+/g, "-");
        const matched = pictureSet(wish);
        if (matched) return matched.id;
    }
    if (typeof settingPictureSet === "string" && settingPictureSet.trim() && settingPictureSet !== "auto") {
        const wish = settingPictureSet.trim().toLowerCase().replace(/[\s_]+/g, "-");
        const matched = pictureSet(wish);
        if (matched) return matched.id;
    }
    return defaultPictureSetForDevice({ layout, deviceMemory });
}

/** Cap WebGL drawing resolution on phones to 2 (1.5 on weak phones); leave desktop/tablet uncapped. */
export function resolveRendererResolution({
    layout = "computer",
    deviceMemory = null,
    devicePixelRatio = 1
} = {}) {
    const raw = Number(devicePixelRatio);
    const dpr = Number.isFinite(raw) && raw > 0 ? raw : 1;
    if (layout !== "phone") return dpr;
    const cap = isWeakPhone({ layout, deviceMemory }) ? WEAK_PHONE_MAX_DPR : PHONE_MAX_DPR;
    return Math.min(dpr, cap);
}

/** Disable MSAA backbuffer antialiasing on phone screens to reduce GPU memory and fill cost. */
export function resolvePhoneAntialias({ layout = "computer" } = {}) {
    return layout !== "phone";
}

/** Match pool caps, ML toggle, and render FPS target for the active device profile. */
export function resolveMatchPoolLimits({ layout = "computer", deviceMemory = null } = {}) {
    if (layout !== "phone") {
        return {
            maxCachedChunks: 80,
            prefetchMargin: 2,
            maxEffects: 200,
            maxPieces: 300,
            maxPuffs: 400,
            maxScorches: 60,
            smokePuffsPerPatch: 16,
            smokeArtPx: 128,
            maxMapMarks: 64,
            enableLearning: true,
            maxRenderFps: 0
        };
    }
    const weak = isWeakPhone({ layout, deviceMemory });
    return {
        maxCachedChunks: weak ? 12 : 18,
        prefetchMargin: weak ? 0 : 1,
        maxEffects: weak ? 60 : 90,
        maxPieces: weak ? 80 : 120,
        maxPuffs: weak ? 100 : 160,
        maxScorches: weak ? 15 : 24,
        smokePuffsPerPatch: weak ? 6 : 8,
        smokeArtPx: 64,
        maxMapMarks: 16,
        enableLearning: false,
        maxRenderFps: PHONE_TARGET_FPS
    };
}

/**
 * Minimum spacing between rendered frames for a frame cap.
 * Adds a 4 FPS cushion (`1000 / (maxFps + 4)`) so 60 Hz (16.67 ms) and 120 Hz
 * (8.33 ms) rAF timers hit an even 30 FPS rather than beating down to 20 FPS.
 */
export function minFrameIntervalForCap(maxFps) {
    const fps = Number(maxFps);
    if (!Number.isFinite(fps) || fps <= 0) return 0;
    return 1000 / (fps + 4);
}

/** Return the next smaller P06 picture set id, or null when already at `very-low`. */
export function nextSmallerPictureSet(currentSetId) {
    const resolved = resolvePictureSet(currentSetId);
    const idx = PICTURE_SETS.findIndex((s) => s.id === resolved);
    if (idx < 0 || idx >= PICTURE_SETS.length - 1) return null;
    return PICTURE_SETS[idx + 1].id;
}

/**
 * Watches real-time render FPS during an active match on a phone and requests
 * stepping down one quality level after staying below threshold for 10 s.
 */
export class PhoneFrameWatchdog {
    constructor({
        enabled = false,
        thresholdFps = PHONE_LOW_FPS_THRESHOLD,
        durationMs = PHONE_LOW_FPS_DURATION_MS,
        warmupMs = 2000
    } = {}) {
        this.enabled = Boolean(enabled);
        this.thresholdFps = thresholdFps;
        this.durationMs = durationMs;
        this.warmupMs = warmupMs;
        this.elapsedActiveMs = 0;
        this.slowMs = 0;
        this.steppedDownOnce = false;
    }

    reset() {
        this.elapsedActiveMs = 0;
        this.slowMs = 0;
        this.steppedDownOnce = false;
    }

    recordSample({
        fps,
        durationMs = 1000,
        paused = false,
        hidden = false,
        contextLost = false
    } = {}) {
        const dt = Number(durationMs);
        if (
            !this.enabled
            || paused
            || hidden
            || contextLost
            || !Number.isFinite(fps)
            || !Number.isFinite(dt)
            || dt <= 0
        ) {
            this.slowMs = 0;
            return { stepDown: false, notify: false };
        }
        this.elapsedActiveMs += dt;
        if (this.elapsedActiveMs <= this.warmupMs) {
            return { stepDown: false, notify: false };
        }
        if (fps < this.thresholdFps) {
            this.slowMs += dt;
        } else {
            this.slowMs = 0;
        }
        if (this.slowMs >= this.durationMs) {
            this.slowMs = 0;
            const notify = !this.steppedDownOnce;
            this.steppedDownOnce = true;
            return { stepDown: true, notify };
        }
        return { stepDown: false, notify: false };
    }
}

/** Warn phone players before starting matches above 4 sides or 256-tile maps. */
export function checkPhoneMatchSizeWarning({
    layout = "computer",
    activeSides = 2,
    mapWidth = 128,
    mapHeight = 128
} = {}) {
    if (layout !== "phone") {
        return { warn: false, tooManySides: false, tooLargeMap: false, reasons: [], message: "" };
    }
    const sides = Number(activeSides) || 0;
    const maxDim = Math.max(Number(mapWidth) || 0, Number(mapHeight) || 0);
    const tooManySides = sides > PHONE_RECOMMENDED_MAX_SIDES;
    const tooLargeMap = maxDim > PHONE_RECOMMENDED_MAX_MAP_TILES;
    if (!tooManySides && !tooLargeMap) {
        return { warn: false, tooManySides: false, tooLargeMap: false, reasons: [], message: "" };
    }
    const reasons = [];
    if (tooManySides) reasons.push(`${sides} sides (recommended: up to ${PHONE_RECOMMENDED_MAX_SIDES})`);
    if (tooLargeMap) reasons.push(`${Number(mapWidth) || maxDim} × ${Number(mapHeight) || maxDim} map (recommended: up to ${PHONE_RECOMMENDED_MAX_MAP_TILES} tiles)`);
    return {
        warn: true,
        tooManySides,
        tooLargeMap,
        reasons,
        message: `Phones handle up to ${PHONE_RECOMMENDED_MAX_SIDES} sides and maps up to ${PHONE_RECOMMENDED_MAX_MAP_TILES} tiles best. This match has ${reasons.join(" and ")}, which can run out of memory and close the page.`
    };
}

/** Estimate loaded GPU picture memory across atlas pages, terrain chunks, and the screen backbuffer. */
export function measureMatchPictureMemory({
    textureAtlasManager = null,
    terrainRenderer = null,
    renderer = null
} = {}) {
    const pictureSetId = textureAtlasManager?.pictureSet ?? null;
    const manifestPages = textureAtlasManager?.manifest?.pages || [];
    const loadedPageKeys = textureAtlasManager?.pages instanceof Map ? [...textureAtlasManager.pages.keys()] : [];
    let atlasRgbaBytes = 0;
    for (const index of loadedPageKeys) {
        const page = manifestPages[index];
        if (page && Number.isFinite(page.width) && Number.isFinite(page.height)) {
            atlasRgbaBytes += page.width * page.height * 4;
        }
    }

    const cachedChunks = terrainRenderer?.chunks instanceof Map ? terrainRenderer.chunks.size : 0;
    const chunkTiles = Number(terrainRenderer?.chunkTiles) || 0;
    const tileSize = Number(terrainRenderer?.grid?.tileSize) || 48;
    const chunkSidePx = chunkTiles > 0 ? chunkTiles * tileSize : 0;
    const terrainRgbaBytes = cachedChunks * chunkSidePx * chunkSidePx * 4;

    const dpr = Number(renderer?.resolution) || 1;
    const bufW = Number(renderer?.gl?.drawingBufferWidth) || Math.round((Number(renderer?.width) || 0) * dpr);
    const bufH = Number(renderer?.gl?.drawingBufferHeight) || Math.round((Number(renderer?.height) || 0) * dpr);
    const backbufferBytes = bufW > 0 && bufH > 0 ? bufW * bufH * 4 : 0;

    const totalBytes = atlasRgbaBytes + terrainRgbaBytes + backbufferBytes;
    const toMB = (bytes) => Number((bytes / 1e6).toFixed(1));
    const toMiB = (bytes) => Number((bytes / 1048576).toFixed(1));

    return {
        pictureSet: pictureSetId,
        dpr,
        pagesLoaded: loadedPageKeys.length,
        atlasRgbaBytes,
        atlasMB: toMB(atlasRgbaBytes),
        atlasMiB: toMiB(atlasRgbaBytes),
        cachedChunks,
        terrainRgbaBytes,
        terrainMB: toMB(terrainRgbaBytes),
        backbufferBytes,
        backbufferMB: toMB(backbufferBytes),
        totalBytes,
        totalMB: toMB(totalBytes),
        totalMiB: toMiB(totalBytes)
    };
}

/** Single-line log summary for P11 picture memory reporting. */
export function formatPictureMemorySummary(stats = {}) {
    return `[P11] Pictures: set=${stats.pictureSet ?? "none"}, dpr=${stats.dpr ?? 1}, `
        + `pages=${stats.pagesLoaded ?? 0} (${Number(stats.atlasMB ?? 0).toFixed(1)} MB), `
        + `terrain=${stats.cachedChunks ?? 0} chunks (${Number(stats.terrainMB ?? 0).toFixed(1)} MB), `
        + `screen=${Number(stats.backbufferMB ?? 0).toFixed(1)} MB, `
        + `total=${Number(stats.totalMB ?? 0).toFixed(1)} MB`;
}
