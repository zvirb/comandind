/** Which sprites a match can draw, so that it loads no others. Plain logic: the game and the atlas packer both use it. */
import { animalSpriteId, wildSpeciesForBiome } from "../game/livestock.js";
import { ROSTER_1950 } from "./roster1950.js";
import { FACTION_IDS, matchSpriteIds, otherSideSpriteIds, rosterForFaction, spriteIdFor } from "./gameData.js";
import { CIVILIAN_BUILDING_CATALOG, INITIAL_SKIRMISH_CIVILIAN_IDS } from "../mapgen/civilianBuildingCatalog.js";
import { TOWN_TECH_TREE } from "../game/townTechData.js";
import { TECH_BUILDING_FALLBACK_ART } from "../game/civilianBuildRules.js";
import { BIOMES, TERRAIN } from "../map/TileMap.js";
import { normalizeBiome } from "../rendering/terrainChunkMath.js";

/** Naval yards and piers, by their shared and their 1950s ids: the 1950s ones are drawn once per direction of the coast. */
const COAST_BUILDINGS = new Set(["naval-yard", "pier", "container-quay", "slipway-piece", "dry-dock", "harbour-crane", "torpedo-store", "pier-berth", ...Object.values(ROSTER_1950).flatMap(({ buildings }) =>
    Object.keys(buildings).filter((id) => buildings[id].facings === 4))]);

const COASTAL_CIVILIAN_BUILDINGS = new Set(["n-1950-quay", "n-1950-boat-shed", "n-1950-lighthouse"]);

/** One stretch of water this big, as a part of the whole map, is a sea. The ponds on land maps stay below 4%. */
const SEA_SHARE = 0.05;

/** Shared aquatic species that only appear on maps with a sea. */
const SEA_SHARED_IDS = new Set(["n-arctic-beluga", "n-arctic-narwhal"]);

/** Whether a unit, building, or shared marine drawing is only any use on a map with a sea. */
export function needsSea(id, def = {}) {
    return def.movementClass === "naval"
        || COAST_BUILDINGS.has(id)
        || COASTAL_CIVILIAN_BUILDINGS.has(id)
        || (typeof id === "string" && (id.startsWith("n-sea-") || SEA_SHARED_IDS.has(id)));
}

/** Whether ships and docks are of use on this map: `tiles` holds a TERRAIN value per tile, row by row. */
export function hasSea({ tiles, width, acrossWaterKind = null }) {
    if (acrossWaterKind) return true;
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

/** Supported climate keys for shared drawings (includes jungle and australia ahead of full mapgen biome rollout). */
const SHARED_CLIMATES = Object.freeze([...BIOMES, "jungle", "australia"]);

/** Climate-specific animal sheets so matches load only the wild and regional species of their climate. */
const ANIMAL_CLIMATES = Object.freeze({
    // RA12
    "n-animal-deer": "temperate",
    "n-animal-gazelle": "desert",
    "n-animal-camel": "desert",
    "n-animal-reindeer": "winter",
    "n-animal-kangaroo": Object.freeze(["desert", "australia"]),
    // GV25 — temperate
    "n-beast-wolf": "temperate",
    "n-beast-wolf-pup": "temperate",
    "n-beast-wild-boar": "temperate",
    "n-beast-boar-piglet": "temperate",
    "n-beast-lynx": "temperate",
    "n-beast-adder": "temperate",
    // GV25 — temperate + winter
    "n-beast-brown-bear": Object.freeze(["temperate", "winter"]),
    "n-beast-bear-cub": Object.freeze(["temperate", "winter"]),
    // GV25 — winter
    "n-beast-white-wolf": "winter",
    "n-beast-polar-bear": "winter",
    "n-beast-polar-bear-cub": "winter",
    "n-beast-wolverine": "winter",
    "n-beast-walrus": "winter",
    // GV25 — desert
    "n-beast-hyena": "desert",
    "n-beast-leopard": "desert",
    "n-beast-cobra": "desert",
    "n-beast-scorpion": "desert",
    // GV25 — multi-region crocodile
    "n-beast-crocodile": Object.freeze(["desert", "jungle", "australia"]),
    // GV25 — wetland / jungle
    "n-beast-alligator": "jungle",
    "n-beast-black-panther": "jungle",
    "n-beast-hippo": "jungle",
    "n-beast-hippo-calf": "jungle",
    "n-beast-tiger": "jungle",
    "n-beast-elephant": "jungle",
    "n-beast-giant-snake": "jungle",
    "n-beast-mosquito-swarm": "jungle",
    // GV25 — australia
    "n-beast-dingo": "australia",
    "n-beast-brown-snake": "australia",
    "n-beast-cassowary": "australia"
});

/** List of climates a shared drawing belongs to, or null if every map can show it. */
export function climatesOf(spriteId) {
    const mapped = ANIMAL_CLIMATES[spriteId];
    if (mapped) return Array.isArray(mapped) ? mapped : [mapped];
    if (spriteId.startsWith("n-arctic-")) return ["winter"];
    if (spriteId.startsWith("n-jungle-")) return ["jungle"];
    if (spriteId.startsWith("n-aus-")) return ["australia"];
    if (spriteId.endsWith("-alpine")) return ["winter"];
    const suffix = SHARED_CLIMATES.find((biome) => spriteId.endsWith(`-${biome}`));
    if (!suffix) return null;
    return [suffix === "wetland" ? "jungle" : suffix];
}

/** The climate bundle label a shared drawing belongs to (`n-trees-winter`), or null for one that every map can show. */
export function climateOf(spriteId) {
    const list = climatesOf(spriteId);
    return list ? list.join("-") : null;
}

/** Whether a map of this climate can show a shared drawing. Without a climate the answer is always yes. */
export function suitsClimate(spriteId, climate = null) {
    const own = climatesOf(spriteId);
    const key = climate === "wetland" ? "jungle" : climate;
    // Saved wetland matches may still have deer from before buffalo herds.
    if (key === "jungle" && spriteId === "n-animal-deer") return true;
    return !own || !key || own.includes(key)
        || (spriteId.startsWith("n-animal-") && spriteId === animalSpriteId(wildSpeciesForBiome(key)));
}

/** Whether a map of this climate and sea presence can show a shared drawing. */
export function suitsShared(spriteId, { climate = null, sea = true } = {}) {
    return suitsClimate(spriteId, climate) && (sea || !needsSea(spriteId));
}

const LAND_PIECES = ["changed-ground", "n-cliff-pieces", "n-cliffs", "n-mine-growth-pit", "n-ore-signs", "n-pit-pieces", "n-quarry", "n-rocks", "n-ruins", "n-spore-tree", "n-tree-damage", "n-tree-debris"];

/** Cliffs, pits, rocks and ruins that nobody has drawn for this climate yet come from temperate land (see TerrainTileAtlas). */
export function borrowedLandIds(spriteIds, climate) {
    const land = normalizeBiome(climate === "jungle" ? "wetland" : climate);
    if (!climate || land === "temperate") return [];
    const known = new Set(spriteIds);
    return LAND_PIECES.filter((id) => !known.has(`${id}-${land}`) && known.has(`${id}-temperate`)).map((id) => `${id}-temperate`);
}

function normalizeSharedClimate(raw) {
    if (raw === "jungle" || raw === "wetland") return "jungle";
    if (raw === "australia" || raw === "western-australia") return "australia";
    return normalizeBiome(raw);
}

/** The climate of the map a match is played on, or null while it isn't known yet. */
export function matchClimate({ savedMatch, mapData, mapId, biome } = {}) {
    const map = savedMatch ? JSON.parse(savedMatch).tileMap : mapData;
    if (map) return normalizeSharedClimate(map.metadata?.climate ?? map.biome);
    return mapId && !biome ? null : normalizeSharedClimate(biome);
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
            const picked = matchSpriteIds(faction, def.id, def).find((id) => drawn.has(id))
                ?? otherSideSpriteIds(faction, def.id).find((id) => drawn.has(id));
            // Train car entities resolve separately, even if the combined roster sheet is absent.
            const extras = def.id === "train"
                ? ["train-engine", "train-wagon"].map((role) => spriteIdFor(faction, role)).filter((id) => drawn.has(id))
                : [];
            if (!picked) return extras;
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

function normalizeCivilianClimate(climate) {
    if (!climate) return null;
    if (climate === "desert" || climate === "winter" || climate === "temperate") return climate;
    if (climate === "wetland" || climate === "jungle" || climate === "australia" || climate === "western-australia") {
        return "temperate";
    }
    return normalizeSharedClimate(climate) === "desert" ? "desert"
        : normalizeSharedClimate(climate) === "winter" ? "winter"
            : "temperate";
}

const CROSS_CLIMATE_TOWN_BUILDINGS = new Set([
    "n-1950-windmill",
    "n-1950-doctors-house-green",
    "n-1950-bakery-green",
    "n-1950-repair-yard-green",
    "n-1950-one-room-school"
]);

/** Return the list of climates a civilian building sprite belongs to, or null if shared/unknown. */
export function civilianBuildingClimates(spriteId) {
    if (CROSS_CLIMATE_TOWN_BUILDINGS.has(spriteId)) return null;
    const def = CIVILIAN_BUILDING_CATALOG[spriteId];
    if (!def) return null;
    return def.climate === "shared" ? null : [def.climate];
}

/** The drawings of the towns' things that a mission puts on its map or brings in later. */
export function missionArtIds(mission) {
    const specs = [
        ...(mission?.map?.startingBuildings || []),
        ...(mission?.spawns || []),
        ...(mission?.events || []).flatMap(({ actions }) => (actions || []).flatMap(({ spawns }) => spawns || []))
    ];
    return [...new Set(specs.map(({ type }) => type).filter((type) => type.startsWith("n-1950-")))];
}

/**
 * The civilian unit (`n-civilian`) and `n-1950-*` civilian town/mayor building
 * sprites that a match should load for its climate, sea presence, and active sides.
 */
export function civilianMatchArtIds(spriteIds, { climate = null, sea = true, factions = [] } = {}) {
    const drawn = new Set(spriteIds);
    const out = new Set();
    if (drawn.has("n-civilian")) out.add("n-civilian");

    const normalizedClimate = normalizeCivilianClimate(climate);
    for (const id of INITIAL_SKIRMISH_CIVILIAN_IDS) {
        const def = CIVILIAN_BUILDING_CATALOG[id];
        if (!def || !drawn.has(id)) continue;
        if (!sea && needsSea(id)) continue;
        if (!normalizedClimate || def.climate === "shared" || CROSS_CLIMATE_TOWN_BUILDINGS.has(id) || def.climate === normalizedClimate) {
            out.add(id);
        }
    }

    const hasCivilianPlayer = Array.isArray(factions)
        && factions.some((f) => f === "civilian" || f === "civilians");
    if (hasCivilianPlayer) {
        for (const entry of TOWN_TECH_TREE.buildings || []) {
            let candidates = [];
            if (normalizedClimate) {
                if (entry.climateArt && Object.keys(entry.climateArt).length > 0) {
                    candidates = entry.climateArt[normalizedClimate] || [];
                } else {
                    candidates = entry.art || [];
                }
            } else {
                candidates = [
                    ...(entry.art || []),
                    ...Object.values(entry.climateArt || {}).flat()
                ];
            }
            if (candidates.length === 0 && TECH_BUILDING_FALLBACK_ART[entry.id]) {
                const fb = TECH_BUILDING_FALLBACK_ART[entry.id];
                candidates = normalizedClimate
                    ? [fb[normalizedClimate] || fb.temperate]
                    : Object.values(fb);
            }
            for (const rawId of candidates) {
                const artId = (rawId.startsWith("n-1950-") || rawId.startsWith("n-2050-")) ? rawId : `n-1950-${rawId}`;
                if (!drawn.has(artId)) continue;
                if (!sea && needsSea(artId)) continue;
                out.add(artId);
            }
        }
    }

    return out;
}
