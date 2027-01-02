/**
 * Priority-queued Web Worker pool for rasterizing static terrain chunk overlays
 * (`groundBorderSurface`, `roadSurface`, `stripMineSurface`) off the main thread.
 *
 * Keeps visible chunks strictly ahead of off-screen prefetch requests, coalesces
 * duplicate requests per `(epoch, key)`, and gracefully disables itself when
 * `Worker` is unavailable (e.g. Jest/Node).
 */

import { createTerrainSurfaceWorker } from "./createTerrainSurfaceWorker.js";

function defaultWorkerCount() {
    const cores = Number(globalThis.navigator?.hardwareConcurrency) || 4;
    return Math.min(3, Math.max(1, cores >> 1)); // a jump needs the parts of six and more chunks at once (M109)
}

export class TerrainSurfacePool {
    constructor({
        onChunkReady = null,
        workerCount = defaultWorkerCount(),
        createWorker = createTerrainSurfaceWorker
    } = {}) {
        this.onChunkReady = onChunkReady;
        this.epoch = 0;
        this.nextReqId = 1;
        this.destroyed = false;
        this.isAvailable = false;
        this.workers = []; // { worker, active }
        this.inFlightByKey = new Map(); // key -> { reqId, epoch, key, ... }
        this.queue = []; // pending requests ordered by priority desc
        this.hasMap = false;

        if (typeof Worker === "undefined") return;
        const count = Math.max(1, Math.floor(Number(workerCount) || 1));
        try {
            for (let i = 0; i < count; i++) {
                const worker = createWorker();
                const slot = { worker, active: 0 };
                worker.onmessage = (event) => this._handleMessage(slot, event.data);
                worker.onerror = () => {
                    // Fail open if a worker crashes in an unusual runtime environment
                    if (slot.active > 0) slot.active--;
                };
                this.workers.push(slot);
            }
            this.isAvailable = this.workers.length > 0;
        } catch {
            this.destroy();
        }
    }

    setMap(grid) {
        if (this.destroyed || !this.isAvailable || !grid) return;
        this.epoch++;
        this.inFlightByKey.clear();
        this.queue.length = 0;
        const snapshot = {
            width: grid.width,
            height: grid.height,
            tileSize: grid.tileSize,
            seed: grid.seed ?? 0,
            tiles: grid.tiles instanceof Uint8Array ? new Uint8Array(grid.tiles) : grid.tiles,
            stripMines: Array.isArray(grid.stripMines) ? grid.stripMines : [],
            startingPositions: (grid.startingPositions ?? []).map(({ x, y }) => ({ x, y })),
            warming: grid.warming ? new Uint8Array(grid.warming) : null
        };
        for (const slot of this.workers) {
            slot.worker.postMessage({ type: "init", epoch: this.epoch, grid: snapshot });
        }
        this.hasMap = true;
    }

    hasPending(key) {
        return this.inFlightByKey.has(key);
    }

    get pendingCount() {
        return this.inFlightByKey.size;
    }

    requestChunk({ key, rect, biome, tileSize, needBorder, needRoad, needStripMine, priority = 1 }) {
        if (this.destroyed || !this.isAvailable || !this.hasMap) return false;
        if (!needBorder && !needRoad && !needStripMine) return false;

        const existing = this.inFlightByKey.get(key);
        if (existing && existing.epoch === this.epoch) {
            // Promote queued prefetch request if the chunk just became visible
            if (priority > existing.priority) {
                existing.priority = priority;
                existing.needBorder = existing.needBorder || Boolean(needBorder);
                existing.needRoad = existing.needRoad || Boolean(needRoad);
                existing.needStripMine = existing.needStripMine || Boolean(needStripMine);
            }
            return true;
        }

        const req = {
            reqId: this.nextReqId++,
            epoch: this.epoch,
            key,
            rect: { x0: rect.x0, y0: rect.y0, width: rect.width, height: rect.height },
            biome,
            tileSize,
            needBorder: Boolean(needBorder),
            needRoad: Boolean(needRoad),
            needStripMine: Boolean(needStripMine),
            priority
        };
        this.inFlightByKey.set(key, req);
        this.queue.push(req);
        this._drain();
        return true;
    }

    _drain() {
        if (this.destroyed || !this.isAvailable || this.queue.length === 0) return;
        // Keep at most 1 active job per worker for snappy high-priority preemption
        while (this.queue.length > 0) {
            let idleSlot = null;
            for (const slot of this.workers) {
                if (slot.active === 0) {
                    idleSlot = slot;
                    break;
                }
            }
            if (!idleSlot) break;

            let bestIdx = 0;
            let bestPrio = this.queue[0].priority;
            for (let i = 1; i < this.queue.length; i++) {
                if (this.queue[i].priority > bestPrio) {
                    bestPrio = this.queue[i].priority;
                    bestIdx = i;
                }
            }
            const req = this.queue.splice(bestIdx, 1)[0];
            if (req.epoch !== this.epoch) continue;
            idleSlot.active++;
            idleSlot.worker.postMessage({
                type: "renderChunk",
                reqId: req.reqId,
                epoch: req.epoch,
                key: req.key,
                rect: req.rect,
                biome: req.biome,
                tileSize: req.tileSize,
                needBorder: req.needBorder,
                needRoad: req.needRoad,
                needStripMine: req.needStripMine
            });
        }
    }

    _handleMessage(slot, msg) {
        if (slot.active > 0) slot.active--;
        if (this.destroyed || !msg || msg.type !== "chunkDone") return;
        const tracked = this.inFlightByKey.get(msg.key);
        if (tracked && tracked.reqId === msg.reqId) {
            this.inFlightByKey.delete(msg.key);
        }
        if (!msg.cancelled && msg.epoch === this.epoch && this.onChunkReady) {
            this.onChunkReady(msg);
        }
        this._drain();
    }

    destroy() {
        if (this.destroyed) return;
        this.destroyed = true;
        this.isAvailable = false;
        this.inFlightByKey.clear();
        this.queue.length = 0;
        for (const slot of this.workers) {
            try {
                slot.worker.terminate();
            } catch {
                // ignore
            }
        }
        this.workers.length = 0;
    }
}
