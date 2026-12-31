export function createTerrainSurfaceWorker() {
    return new Worker(new URL("./terrainSurfaceWorker.js", import.meta.url), { type: "module" });
}
