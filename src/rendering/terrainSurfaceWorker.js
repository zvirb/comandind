/**
 * Web Worker that rasterizes static terrain chunk overlays (ground borders,
 * roads/bridges, and strip-mine surfaces) off the main thread so panning into
 * uncached chunks never drops frames.
 *
 * NOTE: Deliberately NOT named `*.worker.js` because `vite.config.js` marks
 * `*.worker.js` and `?worker` as external during bundling.
 */

import { prepareGroundBorderStaticChunk } from "./groundBorderSurface.js";
import { renderRoadChunk } from "./roadSurface.js";
import { renderStripMineChunk, stripMinePaintSize } from "./stripMineSurface.js";

let currentEpoch = 0;
let currentGrid = null;

function collectTransferables(borderStatic, road, stripMine) {
    const seen = new Set();
    const out = [];
    const add = (buf) => {
        if (buf instanceof ArrayBuffer && !seen.has(buf)) {
            seen.add(buf);
            out.push(buf);
        }
    };
    if (borderStatic) {
        add(borderStatic.rawOpen?.buffer);
        add(borderStatic.rawNotRoad?.buffer);
        add(borderStatic.grassF?.buffer);
        add(borderStatic.earthF?.buffer);
        add(borderStatic.shoreF?.buffer);
        add(borderStatic.rockF?.buffer);
        add(borderStatic.openGate?.buffer);
        add(borderStatic.staticPixels?.buffer);
    }
    if (road) {
        add(road.groundPixels?.buffer);
        add(road.bridgePixels?.buffer);
    }
    if (stripMine) {
        add(stripMine.pixels?.buffer);
    }
    return out;
}

self.onmessage = (event) => {
    const msg = event.data;
    if (!msg || typeof msg !== "object") return;

    if (msg.type === "init") {
        currentEpoch = msg.epoch;
        currentGrid = msg.grid || null;
        return;
    }

    if (msg.type === "renderChunk") {
        const { reqId, epoch, key, rect, biome, tileSize, needBorder, needRoad, needStripMine } = msg;
        if (epoch !== currentEpoch || !currentGrid) {
            self.postMessage({ type: "chunkDone", reqId, epoch, key, cancelled: true });
            return;
        }
        const borderStatic = needBorder
            ? prepareGroundBorderStaticChunk(currentGrid, rect, { biome })
            : null;
        const road = needRoad
            ? renderRoadChunk(currentGrid, rect, { biome, tileSize })
            : null;
        const stripMine = needStripMine
            ? renderStripMineChunk(currentGrid, rect, { biome, tileSize: stripMinePaintSize(tileSize) })
            : null;
        const transfer = collectTransferables(borderStatic, road, stripMine);
        self.postMessage(
            {
                type: "chunkDone",
                reqId,
                epoch,
                key,
                cancelled: false,
                needBorder,
                needRoad,
                needStripMine,
                borderStatic,
                road,
                stripMine
            },
            transfer
        );
    }
};
