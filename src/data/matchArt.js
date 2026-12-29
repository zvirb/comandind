/** Which sprites a match can draw, so that it loads no others. Plain logic: the game and the atlas packer both use it. */
import { ROSTER_1950 } from "./roster1950.js";
import { FACTION_IDS, matchSpriteIds, rosterForFaction } from "./gameData.js";
import { BIOMES, TERRAIN } from "../map/TileMap.js";
import { normalizeBiome } from "../rendering/terrainChunkMath.js";

/** Naval yards and piers, by their shared and their 1950s ids: the 1950s ones are drawn once per direction of the coast. */
const COAST_BUILDINGS = new Set(["naval-yard", "pier", "container-quay", "slipway-piece", "dry-dock", "harbour-crane", "torpedo-store", "pier-berth", ...Object.values(ROSTER_1950).flatMap(({ buildings }) =>
    Object.keys(buildings).filter((id) => buildings[id].facings === 4))]);

/** One stretch of water this big, as a part of the whole map, is a sea. The ponds on land maps stay below 4%. */
const SEA_SHARE = 0.05;

/** Whether a unit or building is only any use on a map with a sea. */
export function needsSea(id, def = {}) {
    return def.movementClass === "naval" || COAST_BUILDINGS.has(id);
}

/** Whether ships and docks are of use on this map: `tiles` holds a TERRAIN value per tile, row by row. */
export function hasSea({ tiles, width }) {
    const needed = tiles.length * SEA_SHARE;
    const seen = new Uint8Array(tiles.length);
    for (let first = 0; first < tiles.length; first++) {
        if (seen[first] || tiles[first] !== TERRAIN.WATER) continue;
        const body = [first];
        seen[first] = 1;
        for (let next = 0; next < body.length; next++) {
            const at = body[next];
            const x = at % width;
            for (const to of [x > 0 ? at - 1 : -1, x < width - 1 ? at + 1 : -1, at - width, at + width]) {
                if (to < 0 || seen[to] || tiles[to] !== TERRAIN.WATER) continue;
                seen[to] = 1;
                body.push(to);
            }
        }
        if (body.length >= needed) return true;
    }
    return false;
}

/** Climate-specific animal sheets so matches load only the wild and desert species of their climate. */
const ANIMAL_CLIMATES = Object.freeze({
    "n-animal-deer": "temperate",
    "n-animal-gazelle": "desert",
    "n-animal-camel": "desert",
    "n-animal-reindeer": "winter"
});

/** The climate a shared drawing belongs to (`n-trees-winter`), or null for one that every map can show. */
export function climateOf(spriteId) {
    if (ANIMAL_CLIMATES[spriteId]) return ANIMAL_CLIMATES[spriteId];
    if (spriteId.endsWith("-alpine")) return "winter";
    return BIOMES.find((biome) => spriteId.endsWith(`-${biome}`)) ?? null;
}

/** Whether a map of this climate can show a shared drawing. Without a climate the answer is always yes. */
export function suitsClimate(spriteId, climate = null) {
    const own = climateOf(spriteId);
    return !own || !climate || own === climate;
}

/** The climate of the map a match is played on, or null while it isn't known yet. */
export function matchClimate({ savedMatch, mapData, mapId, biome } = {}) {
    const map = savedMatch ? JSON.parse(savedMatch).tileMap : mapData;
    if (map) return normalizeBiome(map.metadata?.climate ?? map.biome);
    return mapId && !biome ? null : normalizeBiome(biome);
}

/** The sides in a match, from the parameters it starts with. The map editor and the sprite test always use the first two. */
export function matchFactions(params = {}) {
    if (params.savedMatch) return matchFactions(JSON.parse(params.savedMatch).meta.params);
    if (params.players?.length > 0) return [...new Set(params.players.map(({ faction }) => faction))];
    const own = params.playerFaction || params.faction || FACTION_IDS[0];
    return [own, FACTION_IDS.find((id) => id !== own)];
}

/**
 * The unit and building sprites that a match of `factions` can show: for each definition the drawing that EntityFactory
 * picks, which is the 1950s one, or the 2050 one until that is drawn. A drawing no definition uses is not in it.
 *
 * @param {Iterable<string>} spriteIds the drawings there are
 * @param {{factions?: string[], defs: Iterable<object>, sea?: boolean}} match
 */
export function matchArtIds(spriteIds, { factions = FACTION_IDS, defs, sea = true }) {
    const drawn = new Set(spriteIds);
    const wanted = [...defs].filter((def) => sea || !needsSea(def.id, def));
    const bareStubs = wanted.every((d) => !d.factions && !d.covers);
    const units = bareStubs ? [] : wanted.filter((d) => d.width === undefined);
    const buildings = bareStubs ? [] : wanted.filter((d) => d.width !== undefined);
    return new Set(factions.flatMap((faction) => {
        const list = bareStubs
            ? rosterForFaction(wanted, faction)
            : [...rosterForFaction(units, faction, "units"), ...rosterForFaction(buildings, faction, "buildings")];
        return list.flatMap((def) => {
            const picked = matchSpriteIds(faction, def.id, def).find((id) => drawn.has(id));
            if (!picked) return [];
            const extras = [];
            if (drawn.has(`${picked}-turret`)) extras.push(`${picked}-turret`);
            if (Array.isArray(def.turrets)) {
                for (const mount of def.turrets) {
                    if (mount?.spriteId && drawn.has(mount.spriteId)) extras.push(mount.spriteId);
                }
            }
            return [picked, ...extras];
        });
    }));
}
