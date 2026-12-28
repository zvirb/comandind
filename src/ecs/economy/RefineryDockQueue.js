/**
 * Refinery dock geometry and FIFO unload queue (EC03).
 *
 * Pure, deterministic simulation helper with no DOM/PIXI dependencies and
 * no `Math.random()` / `Date.now()` calls.
 *
 * Supports crystal harvesters, food harvesters, and metal trucks queueing at
 * the same refinery dock, fitting vehicles up to 3 tiles long with safe
 * spacing between waiting slots and tracking staged unload animation progress.
 */

export const MAX_DOCK_VEHICLE_LENGTH_TILES = 3;
export const DOCK_BAY_LENGTH_TILES = 3;
export const DOCK_BAY_WIDTH_TILES = 2;
export const QUEUE_SLOT_SPACING_TILES = 3.5;
export const DEFAULT_UNLOAD_ANIMATION_MS = 2500;

export const UNLOAD_PHASES = Object.freeze({
    DOCKING: "docking",
    TIPPING: "tipping",
    CLEARING: "clearing"
});

export const DEFAULT_REFINERY_RESOURCES = Object.freeze([
    "crystal",
    "food",
    "steel",
    "concrete",
    "copper",
    "diesel"
]);

const APPROACH_VECTORS = Object.freeze({
    north: Object.freeze({ dx: 0, dy: -1 }),
    south: Object.freeze({ dx: 0, dy: 1 }),
    east: Object.freeze({ dx: 1, dy: 0 }),
    west: Object.freeze({ dx: -1, dy: 0 })
});

/**
 * Resolve the unload animation phase from normalized progress in [0, 1].
 * - [0.00, 0.20): docking
 * - [0.20, 0.85): tipping
 * - [0.85, 1.00]: clearing
 */
export function computeUnloadPhase(progress) {
    const p = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
    if (p < 0.2) return UNLOAD_PHASES.DOCKING;
    if (p < 0.85) return UNLOAD_PHASES.TIPPING;
    return UNLOAD_PHASES.CLEARING;
}

/**
 * Compute dock bay bounds and waiting queue slot positions for a refinery.
 * Both the bay length and spacing between waiting slots accommodate vehicles
 * at least `MAX_DOCK_VEHICLE_LENGTH_TILES` (3) tiles long.
 */
export function computeDockGeometry({
    x = 0,
    y = 0,
    tileSize = 48,
    approachDir = "south",
    dockOffsetTiles = 0,
    bayLengthTiles = DOCK_BAY_LENGTH_TILES,
    bayWidthTiles = DOCK_BAY_WIDTH_TILES,
    queueSlotSpacingTiles = QUEUE_SLOT_SPACING_TILES
} = {}) {
    const dirKey = Object.prototype.hasOwnProperty.call(APPROACH_VECTORS, approachDir)
        ? approachDir
        : "south";
    const dir = APPROACH_VECTORS[dirKey];

    const safeTileSize = Math.max(1, tileSize);
    const effectiveBayLengthTiles = Math.max(MAX_DOCK_VEHICLE_LENGTH_TILES, bayLengthTiles);
    const effectiveBayWidthTiles = Math.max(1, bayWidthTiles);
    const effectiveSlotSpacingTiles = Math.max(MAX_DOCK_VEHICLE_LENGTH_TILES, queueSlotSpacingTiles);

    const bayLengthPx = effectiveBayLengthTiles * safeTileSize;
    const bayWidthPx = effectiveBayWidthTiles * safeTileSize;
    const slotSpacingPx = effectiveSlotSpacingTiles * safeTileSize;
    const offsetPx = dockOffsetTiles * safeTileSize;

    const entryPoint = {
        x: x + dir.dx * offsetPx,
        y: y + dir.dy * offsetPx
    };
    const dockPoint = {
        x: x + dir.dx * (offsetPx + bayLengthPx * 0.5),
        y: y + dir.dy * (offsetPx + bayLengthPx * 0.5)
    };
    const exitPoint = {
        x: x + dir.dx * (offsetPx + bayLengthPx),
        y: y + dir.dy * (offsetPx + bayLengthPx)
    };

    const isHorizontal = dir.dx !== 0;
    const rectWidth = isHorizontal ? bayLengthPx : bayWidthPx;
    const rectHeight = isHorizontal ? bayWidthPx : bayLengthPx;

    const dockRect = {
        x: dockPoint.x - rectWidth * 0.5,
        y: dockPoint.y - rectHeight * 0.5,
        width: rectWidth,
        height: rectHeight,
        lengthPx: bayLengthPx,
        widthPx: bayWidthPx,
        lengthTiles: effectiveBayLengthTiles,
        widthTiles: effectiveBayWidthTiles
    };

    function getQueueSlotPoint(slotIndex = 0) {
        const index = Math.max(0, Math.floor(slotIndex));
        const dist = (index + 1) * slotSpacingPx;
        return {
            x: dockPoint.x + dir.dx * dist,
            y: dockPoint.y + dir.dy * dist
        };
    }

    return {
        origin: { x, y },
        tileSize: safeTileSize,
        approachDir: dirKey,
        dir,
        bayLengthTiles: effectiveBayLengthTiles,
        bayWidthTiles: effectiveBayWidthTiles,
        bayLengthPx,
        bayWidthPx,
        queueSlotSpacingTiles: effectiveSlotSpacingTiles,
        slotSpacingPx,
        entryPoint,
        dockPoint,
        exitPoint,
        dockRect,
        getQueueSlotPoint
    };
}

/**
 * Deterministic FIFO unload queue for a single refinery dock.
 */
export class RefineryDockQueue {
    constructor(refineryId, options = {}) {
        this.refineryId = refineryId;
        this.acceptedResources = Array.isArray(options.acceptedResources) && options.acceptedResources.length > 0
            ? new Set(options.acceptedResources)
            : new Set(DEFAULT_REFINERY_RESOURCES);
        this.tileSize = options.tileSize ?? 48;
        this.defaultUnloadDurationMs = Math.max(
            0,
            options.unloadDurationMs ?? DEFAULT_UNLOAD_ANIMATION_MS
        );
        this.maxQueueLength = options.maxQueueLength ?? Infinity;

        this.geometry = computeDockGeometry({
            x: options.x ?? 0,
            y: options.y ?? 0,
            tileSize: this.tileSize,
            approachDir: options.approachDir ?? "south",
            dockOffsetTiles: options.dockOffsetTiles ?? 0,
            bayLengthTiles: options.bayLengthTiles ?? DOCK_BAY_LENGTH_TILES,
            bayWidthTiles: options.bayWidthTiles ?? DOCK_BAY_WIDTH_TILES,
            queueSlotSpacingTiles: options.queueSlotSpacingTiles ?? QUEUE_SLOT_SPACING_TILES
        });

        this.active = null;
        this.waiting = [];
    }

    acceptsResource(resourceType) {
        return this.acceptedResources.has(resourceType);
    }

    /**
     * Request access to the refinery dock bay.
     * Grants immediate docking if the bay is empty; otherwise appends to the FIFO queue.
     */
    requestDock(entityId, resourceType, now = 0, options = {}) {
        if (!this.acceptsResource(resourceType)) {
            return {
                status: "rejected",
                reason: "unsupported_resource",
                slot: -1,
                position: null
            };
        }

        if (this.active && this.active.entityId === entityId) {
            return {
                status: "docked",
                slot: -1,
                position: { ...this.geometry.dockPoint },
                durationMs: this.active.durationMs,
                progress: this.active.progress,
                phase: this.active.phase
            };
        }

        const existingIndex = this.waiting.findIndex((entry) => entry.entityId === entityId);
        if (existingIndex !== -1) {
            return {
                status: "queued",
                slot: existingIndex,
                position: this.geometry.getQueueSlotPoint(existingIndex)
            };
        }

        if (!this.active) {
            const durationMs = Math.max(0, options.durationMs ?? this.defaultUnloadDurationMs);
            const progress = durationMs === 0 ? 1 : 0;
            const phase = computeUnloadPhase(progress);
            this.active = {
                entityId,
                resourceType,
                startTime: now,
                durationMs,
                progress,
                phase
            };
            return {
                status: "docked",
                slot: -1,
                position: { ...this.geometry.dockPoint },
                durationMs,
                progress,
                phase
            };
        }

        if (this.waiting.length >= this.maxQueueLength) {
            return {
                status: "rejected",
                reason: "queue_full",
                slot: -1,
                position: null
            };
        }

        const slot = this.waiting.length;
        this.waiting.push({
            entityId,
            resourceType,
            enqueuedAt: now,
            durationMs: options.durationMs !== undefined ? Math.max(0, options.durationMs) : null
        });

        return {
            status: "queued",
            slot,
            position: this.geometry.getQueueSlotPoint(slot)
        };
    }

    /**
     * Advance progress and animation phase for the vehicle currently in the dock bay.
     */
    updateUnload(now = 0) {
        if (!this.active) return null;

        const elapsedMs = Math.max(0, now - this.active.startTime);
        const durationMs = this.active.durationMs;
        const progress = durationMs > 0 ? Math.min(1, elapsedMs / durationMs) : 1;
        const phase = computeUnloadPhase(progress);

        this.active.progress = progress;
        this.active.phase = phase;

        return {
            entityId: this.active.entityId,
            resourceType: this.active.resourceType,
            elapsedMs,
            durationMs,
            progress,
            phase,
            completed: progress >= 1
        };
    }

    /** How long until everyone who is here has unloaded, in ms. */
    getRemainingMs(now = 0) {
        const active = this.active ? Math.max(0, this.active.durationMs - (now - this.active.startTime)) : 0;
        return this.waiting.reduce((sum, { durationMs }) => sum + (durationMs ?? this.defaultUnloadDurationMs), active);
    }

    /**
     * Release a docked or waiting entity. If the active entity is released,
     * the head of the FIFO queue is promoted immediately into the bay.
     */
    release(entityId, now = 0) {
        if (this.active && this.active.entityId === entityId) {
            this.active = null;
            let promoted = null;
            if (this.waiting.length > 0) {
                const next = this.waiting.shift();
                const durationMs = next.durationMs !== null
                    ? next.durationMs
                    : this.defaultUnloadDurationMs;
                const progress = durationMs === 0 ? 1 : 0;
                const phase = computeUnloadPhase(progress);
                this.active = {
                    entityId: next.entityId,
                    resourceType: next.resourceType,
                    startTime: now,
                    durationMs,
                    progress,
                    phase
                };
                promoted = {
                    ...this.active,
                    position: { ...this.geometry.dockPoint }
                };
            }
            return { released: true, wasActive: true, promoted };
        }

        const waitIndex = this.waiting.findIndex((entry) => entry.entityId === entityId);
        if (waitIndex !== -1) {
            this.waiting.splice(waitIndex, 1);
            return { released: true, wasActive: false, promoted: null };
        }

        return { released: false, wasActive: false, promoted: null };
    }

    /**
     * Returns -1 when docked in the bay, 0..N-1 when waiting in line, or null if absent.
     */
    getQueuePosition(entityId) {
        if (this.active && this.active.entityId === entityId) return -1;
        const idx = this.waiting.findIndex((entry) => entry.entityId === entityId);
        return idx === -1 ? null : idx;
    }

    getSnapshot() {
        return {
            refineryId: this.refineryId,
            acceptedResources: Array.from(this.acceptedResources),
            active: this.active ? { ...this.active } : null,
            waiting: this.waiting.map((entry, slot) => ({
                ...entry,
                slot,
                position: this.geometry.getQueueSlotPoint(slot)
            })),
            queueLength: this.waiting.length,
            geometry: this.geometry
        };
    }

    clear() {
        this.active = null;
        this.waiting = [];
    }
}
