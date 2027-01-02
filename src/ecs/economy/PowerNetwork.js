/**
 * Where power reaches: a faction's power grids by distance.
 *
 * A building with `powerRange` in buildings.json (power plants, substations)
 * is a source: it feeds every building of its faction that its range touches.
 * Sources join into one network when one stands in the other's range, or when
 * a high voltage line links them. Each network lives on its own plants. A
 * building that needs power and that no network reaches stays dark (Markus,
 * 27 Dec 2026: "Build it, but it stays dark").
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

import { BuildingComponent, TransformComponent } from "../Component.js";
import { effectiveBuildingPowerRequired } from "../building/baseDefences.js";
import { computeFactionPowerGrid, isBuildingOnline, lookupBuildingDef } from "./PowerGrid.js";

export const OUT_OF_RANGE_MESSAGE = "No power here: build a power plant or a substation in reach";
export const NO_SUPPLY_MESSAGE = "This substation gets no power: link it to a power plant";

/** Finished buildings of `faction` as plain rectangles in world pixels, oldest first. */
function collectBuildings(worldOrEntities, faction, buildingDefs) {
    const out = [];
    for (const entity of worldOrEntities?.entities ?? worldOrEntities ?? []) {
        if (!entity?.active || entity.destroyed) continue;
        const building = entity.getComponent(BuildingComponent);
        const at = entity.getComponent(TransformComponent);
        if (!building || !at || (building.playerId ?? building.faction) !== faction || building.constructing || building.active === false) continue;
        const def = lookupBuildingDef(buildingDefs, building.buildingType) ?? {};
        out.push({
            id: entity.id,
            entity,
            def,
            x: at.x,
            y: at.y,
            halfWidth: (building.footprintWidth || 0) / 2,
            halfHeight: (building.footprintHeight || 0) / 2,
            range: Math.max(0, Number(def.powerRange) || 0),
            needsPower: effectiveBuildingPowerRequired(def, building.buildingType, building.powerRequired) > 0
        });
    }
    return out.sort((a, b) => a.id - b.id);
}

/** Pixels from a point to the nearest edge of a building; 0 inside it. */
export function distanceToBuilding(x, y, building) {
    return Math.hypot(
        Math.max(0, Math.abs(x - building.x) - building.halfWidth),
        Math.max(0, Math.abs(y - building.y) - building.halfHeight)
    );
}

const reaches = (source, building, tileSize) =>
    distanceToBuilding(source.x, source.y, building) <= source.range * tileSize;

/**
 * All power networks of a faction.
 *
 * @param {object} options
 * @param {Iterable<[number, number]>} [options.links] - entity ids of sources joined by a standing line
 * @returns {{networks: object[], networkOf: Map<number, object>, sources: object[], dark: object[], total: object}}
 *   `networks` have an `id` (their oldest source), `sources`, `buildings` and `grid` (see computeFactionPowerGrid);
 *   `dark` are the buildings that need power and get none; `total` is every network added up.
 */
export function computePowerNetworks({ world, faction, buildingDefs, tileSize = 48, links = [], pollution = 0, darkPowerShare = 0.85 }) {
    const buildings = collectBuildings(world, faction, buildingDefs);
    const sources = buildings.filter((building) => building.range > 0);

    // Union-find over the sources; the oldest source names the network
    const parent = new Map(sources.map(({ id }) => [id, id]));
    const root = (id) => {
        while (parent.get(id) !== id) id = parent.get(id);
        return id;
    };
    const join = (a, b) => {
        const [ra, rb] = [root(a), root(b)];
        if (ra !== rb) parent.set(Math.max(ra, rb), Math.min(ra, rb));
    };
    for (let i = 0; i < sources.length; i++) {
        for (let j = i + 1; j < sources.length; j++) {
            if (reaches(sources[i], sources[j], tileSize) || reaches(sources[j], sources[i], tileSize)) {
                join(sources[i].id, sources[j].id);
            }
        }
    }
    for (const [a, b] of links) {
        if (parent.has(a) && parent.has(b)) join(a, b);
    }

    const byRoot = new Map();
    for (const source of sources) {
        const id = root(source.id);
        if (!byRoot.has(id)) byRoot.set(id, { id, sources: [], buildings: [] });
        byRoot.get(id).sources.push(source);
    }

    const networkOf = new Map();
    const dark = [];
    for (const building of buildings) {
        const network = building.range > 0
            ? byRoot.get(root(building.id))
            : byRoot.get(nearestSourceRoot(building, sources, root, tileSize));
        if (network) {
            network.buildings.push(building);
            networkOf.set(building.id, network);
        } else if (building.needsPower) {
            dark.push(building);
        }
    }

    const networks = [...byRoot.values()];
    for (const network of networks) {
        network.grid = computeFactionPowerGrid(network.buildings.map(({ entity }) => entity), faction, buildingDefs, { pollution, darkPowerShare });
        if (network.grid.totalProduced <= 0) dark.push(...network.buildings.filter(({ needsPower }) => needsPower));
    }
    dark.sort((a, b) => a.id - b.id);
    return {
        faction,
        networks,
        networkOf,
        sources,
        dark,
        total: computeFactionPowerGrid(buildings.map(({ entity }) => entity), faction, buildingDefs, { pollution, darkPowerShare })
    };
}

/** The network of the nearest source in reach. Where two networks overlap, a building hangs on one of them. */
function nearestSourceRoot(building, sources, root, tileSize) {
    let best = null;
    let bestDistance = Infinity;
    for (const source of sources) {
        const distance = distanceToBuilding(source.x, source.y, building);
        if (distance <= source.range * tileSize && distance < bestDistance) {
            best = source;
            bestDistance = distance;
        }
    }
    return best && root(best.id);
}

/**
 * The network at a point on the map, or null in the dark. The nearest source in reach wins.
 * With half a width and height it is the network that a building there would hang on.
 */
export function networkAt(power, x, y, tileSize = 48, { halfWidth = 0, halfHeight = 0 } = {}) {
    let best = null;
    let bestDistance = Infinity;
    for (const source of power.sources) {
        const distance = distanceToBuilding(source.x, source.y, { x, y, halfWidth, halfHeight });
        if (distance <= source.range * tileSize && distance < bestDistance) {
            best = source;
            bestDistance = distance;
        }
    }
    return best && power.networkOf.get(best.id);
}

/** Whether a building runs, and why not: see isBuildingOnline, plus the ones that no network reaches. */
export function buildingPowerStatus(entity, power, buildingDefs) {
    const building = entity.getComponent(BuildingComponent);
    const buildingType = building?.buildingType;
    const def = lookupBuildingDef(buildingDefs, buildingType);
    if (!(effectiveBuildingPowerRequired(def, buildingType, building?.powerRequired) > 0)) return { online: true, reason: "ok", message: "", speed: 1 };
    const network = power.networkOf.get(entity.id);
    if (!network) return { online: false, reason: "out-of-range", message: OUT_OF_RANGE_MESSAGE, speed: 0 };
    if (network.grid.totalProduced <= 0) return { online: false, reason: "no-supply", message: NO_SUPPLY_MESSAGE, speed: 0 };
    const status = isBuildingOnline(def, network.grid);
    return { ...status, speed: status.online ? network.grid.productionSpeedMultiplier : 0 };
}
