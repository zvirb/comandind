/**
 * Capability and per-faction roster helpers (F19).
 *
 * Rules ask what a unit or building can do (is a headquarters, takes cargo,
 * repairs vehicles, builds units of a class, unpacks into a yard) rather than
 * checking a fixed shared id like `hq` or `refinery`.
 *
 * Shared role ids stay as stand-ins until a faction has its own data entry
 * in `units.json` / `buildings.json`. When a faction-specific entry covers a
 * shared id (via its own `covers` field, `ROSTER_1950`, or
 * `ROSTER_1950_BUILDING_ROLES`), the stand-in leaves that faction's build menu
 * and starting loadout.
 *
 * Pure logic: no PIXI, DOM, timers or randomness.
 */
import { ROSTER_1950 } from "./roster1950.js";

export const BUILDING_CAPABILITIES = Object.freeze([
    "headquarters",
    "dropoff",
    "repair",
    "radar",
    "wall",
    "farm",
    "supply",
    "air-drop",
    "build-infantry",
    "build-vehicles",
    "build-air",
    "build-naval",
    "pier"
]);

export const UNIT_CAPABILITIES = Object.freeze([
    "builder",
    "harvester",
    "food-harvester",
    "mobile-mine",
    "mine-truck",
    "oil-rig",
    "oil-tanker",
    "supply",
    "engineer",
    "heavy"
]);

export const DEFAULT_BUILDING_CAPABILITIES = Object.freeze({
    hq: Object.freeze(["headquarters", "dropoff", "supply", "air-drop"]),
    refinery: Object.freeze(["dropoff", "supply"]),
    factory: Object.freeze(["build-vehicles", "supply"]),
    barracks: Object.freeze(["build-infantry"]),
    airfield: Object.freeze(["build-air", "air-drop"]),
    repair: Object.freeze(["repair", "supply"]),
    radar: Object.freeze(["radar"]),
    wall: Object.freeze(["wall"]),
    farm: Object.freeze(["farm"]),
    "naval-yard": Object.freeze(["build-naval"]),
    pier: Object.freeze(["pier"])
});

export const DEFAULT_UNIT_CAPABILITIES = Object.freeze({
    builder: Object.freeze(["builder", "heavy"]),
    mcv: Object.freeze(["builder", "heavy"]),
    "salvage-crawler": Object.freeze(["builder", "heavy"]),
    harvester: Object.freeze(["harvester"]),
    "food-harvester": Object.freeze(["food-harvester"]),
    "mobile-mine": Object.freeze(["mobile-mine", "heavy"]),
    "mine-truck": Object.freeze(["mine-truck", "heavy"]),
    "metal-truck": Object.freeze(["mine-truck", "heavy"]),
    "supply-truck": Object.freeze(["supply"]),
    engineer: Object.freeze(["engineer"]),
    "heavy-tank": Object.freeze(["heavy"]),
    "oil-rig": Object.freeze(["oil-rig", "heavy"]),
    "oil-tanker": Object.freeze(["oil-tanker", "heavy"]),
    "offshore-oil-rig": Object.freeze(["heavy"]),
    "tanker-barge": Object.freeze(["heavy"]),
    walker: Object.freeze(["heavy"])
});

/**
 * Shared role ids for 1950s buildings whose footprints differ from the 2050
 * stand-in (so `roster1950.js` leaves their `covers` null). Source of truth:
 * `docs/work-queue/roster_1950.py`.
 */
export const ROSTER_1950_BUILDING_ROLES = Object.freeze({
    a: Object.freeze({
        // crystal-power-station (SA-W03) is dirty Tier-2 crystal-coal power, so power-adv remains clean-power stand-in until SA-W26/SA-W27.
        "hut-camp": "barracks",
        "ordnance-office": "tech",
        airbase: "airfield",
        "crystal-vault": "silo",
        "atomic-bomber-field": "superweapon",
        "oil-refinery": "petrochem",
        "naval-yard": "naval-yard",
        pier: "pier"
    }),
    b: Object.freeze({
        "generator-pit": "power",
        // blueglass-boiler (SB-W03) is dirty Tier-2 crystal-coal power, so power-adv remains clean-power stand-in until wind-charger/stream-turbine.
        "tent-camp": "barracks",
        "cave-arsenal": "tech",
        "smugglers-airstrip": "airfield",
        "buried-cache": "silo",
        "gas-rocket-site": "superweapon",
        "oil-still": "petrochem",
        "boat-slip": "naval-yard",
        jetty: "pier"
    }),
    c: Object.freeze({
        "reagent-silo": "silo",
        "chemistry-works": "petrochem",
        "marine-slipway": "naval-yard",
        "research-pier": "pier"
    })
});

const EMPTY = Object.freeze([]);
const PREFIXES = Object.freeze(Object.keys(ROSTER_1950));

function lookup(defs, idOrDef) {
    if (!idOrDef) return { id: null, def: null };
    if (typeof idOrDef === "object") return { id: idOrDef.id ?? null, def: idOrDef };
    if (defs instanceof Map) return { id: idOrDef, def: defs.get(idOrDef) ?? null };
    if (defs && typeof defs === "object") {
        const raw = defs[idOrDef] ?? null;
        return { id: idOrDef, def: raw && !raw.id ? { ...raw, id: idOrDef } : raw };
    }
    return { id: idOrDef, def: null };
}

function valuesOf(defs) {
    if (!defs) return [];
    if (defs instanceof Map) return [...defs.values()];
    if (Array.isArray(defs)) return defs;
    return Object.entries(defs)
        .filter(([id, val]) => !id.startsWith("_") && val && typeof val === "object")
        .map(([id, val]) => (val.id ? val : { ...val, id }));
}

function factionPrefix(factionId) {
    if (factionId === "factionA") return "a";
    if (factionId === "factionB") return "b";
    if (factionId === "factionC") return "c";
    const match = /^faction([A-Z])$/.exec(factionId || "");
    return match ? match[1].toLowerCase() : null;
}

function inferPrefix(def, factionId) {
    const direct = factionPrefix(factionId);
    if (direct) return direct;
    if (Array.isArray(def?.factions) && def.factions.length === 1) {
        return factionPrefix(def.factions[0]);
    }
    return null;
}

function rosterCoversFor(prefix, id, kind) {
    if (!prefix || !id) return null;
    if (kind !== "buildings") {
        const unitCovers = ROSTER_1950[prefix]?.units?.[id]?.covers;
        if (unitCovers && unitCovers !== id) return unitCovers;
    }
    if (kind !== "units") {
        const bldgCovers = ROSTER_1950[prefix]?.buildings?.[id]?.covers;
        if (bldgCovers && bldgCovers !== id) return bldgCovers;
        const roleCovers = ROSTER_1950_BUILDING_ROLES[prefix]?.[id];
        if (roleCovers && roleCovers !== id) return roleCovers;
    }
    return null;
}

/** Shared stand-in id that `def` covers for `factionId`, if any (excluding itself). */
export function coveredIdOf(def, factionId = null, kind = null) {
    if (!def || !def.id) return null;
    if (def.covers && def.covers !== def.id) return def.covers;
    const prefix = inferPrefix(def, factionId);
    if (prefix) return rosterCoversFor(prefix, def.id, kind);
    // When no faction was provided, match only if a unique prefix owns this id with a covered role.
    let found = null;
    for (const p of PREFIXES) {
        const candidate = rosterCoversFor(p, def.id, kind);
        if (!candidate) continue;
        if (found && found !== candidate) return null;
        found = candidate;
    }
    return found;
}

/** Role id of a definition or id: its explicit `role`, covered stand-in, or its own id. */
export function roleOf(idOrDef, defs = null, factionId = null, kind = null) {
    const { id, def } = lookup(defs, idOrDef);
    if (def?.role) return def.role;
    const covers = coveredIdOf(def ?? (id ? { id } : null), factionId, kind);
    if (covers) return covers;
    return id;
}

const bareBuildingCapCache = new Map();
const bareUnitCapCache = new Map();

/** Capabilities of a building definition or id. */
export function buildingCapabilitiesOf(idOrDef, buildingDefs = null) {
    if (buildingDefs === null && typeof idOrDef === "string") {
        let cached = bareBuildingCapCache.get(idOrDef);
        if (!cached) {
            const covers = coveredIdOf({ id: idOrDef }, null, "buildings");
            const role = covers || idOrDef;
            cached = DEFAULT_BUILDING_CAPABILITIES[role] ?? DEFAULT_BUILDING_CAPABILITIES[idOrDef] ?? EMPTY;
            bareBuildingCapCache.set(idOrDef, cached);
        }
        return cached;
    }
    const { id, def } = lookup(buildingDefs, idOrDef);
    if (Array.isArray(def?.capabilities)) return def.capabilities;
    const covers = coveredIdOf(def ?? (id ? { id } : null), null, "buildings");
    const role = def?.role || covers || id;
    return DEFAULT_BUILDING_CAPABILITIES[role] ?? DEFAULT_BUILDING_CAPABILITIES[id] ?? EMPTY;
}

/** True iff a building definition or id has `capability`. */
export function hasBuildingCapability(idOrDef, capability, buildingDefs = null) {
    return buildingCapabilitiesOf(idOrDef, buildingDefs).includes(capability);
}

/** Capabilities of a unit definition or id. */
export function unitCapabilitiesOf(idOrDef, unitDefs = null) {
    if (unitDefs === null && typeof idOrDef === "string") {
        let cached = bareUnitCapCache.get(idOrDef);
        if (!cached) {
            const covers = coveredIdOf({ id: idOrDef }, null, "units");
            const role = covers || idOrDef;
            cached = DEFAULT_UNIT_CAPABILITIES[role] ?? DEFAULT_UNIT_CAPABILITIES[idOrDef] ?? EMPTY;
            bareUnitCapCache.set(idOrDef, cached);
        }
        return cached;
    }
    const { id, def } = lookup(unitDefs, idOrDef);
    if (Array.isArray(def?.capabilities)) return def.capabilities;
    const covers = coveredIdOf(def ?? (id ? { id } : null), null, "units");
    const role = def?.role || covers || id;
    return DEFAULT_UNIT_CAPABILITIES[role] ?? DEFAULT_UNIT_CAPABILITIES[id] ?? EMPTY;
}

/** True iff a unit definition or id has `capability`. */
export function hasUnitCapability(idOrDef, capability, unitDefs = null) {
    return unitCapabilitiesOf(idOrDef, unitDefs).includes(capability);
}

/** Producer building capability required to build a unit definition. */
export function producerCapabilityForUnit(def) {
    if (def?.movementClass === "naval" || def?.abilities?.offshoreDeploy) return "build-naval";
    if (def?.class === "infantry") return "build-infantry";
    if (def?.class === "air") return "build-air";
    return "build-vehicles";
}

/** True iff a building (or building id) can serve as an endpoint in `ends`. */
export function canEndLine(buildingOrId, ends, buildingDefs = null, factionId = null) {
    if (!Array.isArray(ends) || ends.length === 0 || !buildingOrId) return false;
    const isComp = typeof buildingOrId === "object" && buildingOrId !== null && "buildingType" in buildingOrId;
    const buildingType = isComp ? buildingOrId.buildingType : (typeof buildingOrId === "object" ? buildingOrId.id : buildingOrId);
    if (ends.includes(buildingType)) return true;
    const def = isComp
        ? (buildingDefs instanceof Map ? buildingDefs.get(buildingType) : buildingDefs?.[buildingType]) ?? { id: buildingType }
        : (typeof buildingOrId === "object" ? buildingOrId : (buildingDefs instanceof Map ? buildingDefs.get(buildingType) : buildingDefs?.[buildingType]) ?? { id: buildingType });
    const role = roleOf(def, buildingDefs, factionId ?? (isComp ? buildingOrId.faction : null), "buildings");
    if (role && ends.includes(role)) return true;
    if (typeof buildingOrId === "object" && buildingOrId?.isDropoff) {
        return ends.includes(buildingOrId.isHeadquarters ? "hq" : "refinery");
    }
    return false;
}

/** Economy vehicle kind for attaching ECS economy components. */
export function economyComponentKind(idOrDef, unitDefs = null) {
    const kinds = ["harvester", "food-harvester", "mobile-mine", "mine-truck", "oil-rig", "oil-tanker"];
    return kinds.find((kind) => hasUnitCapability(idOrDef, kind, unitDefs)) ?? null;
}

/** True if `def` is available to `factionId` (no `factions` list means everyone). */
export function isAvailableToFaction(def, factionId) {
    if (!def) return false;
    return !Array.isArray(def.factions) || def.factions.includes(factionId);
}

/**
 * Shared stand-in ids replaced for `factionId` by a faction-specific entry
 * present in `defs`.
 *
 * @param {Map|object|Array} defs
 * @param {string} factionId
 * @param {"units"|"buildings"|null} [kind]
 * @returns {Set<string>}
 */
export function replacedIdsForFaction(defs, factionId, kind = null) {
    const replaced = new Set();
    for (const def of valuesOf(defs)) {
        if (!isAvailableToFaction(def, factionId)) continue;
        const covers = coveredIdOf(def, factionId, kind);
        if (covers && covers !== def.id) replaced.add(covers);
    }
    return replaced;
}

const rosterMapCache = new WeakMap();

/**
 * Effective definitions available to `factionId`, with any shared stand-in
 * removed once the faction has its own entry covering that stand-in.
 *
 * @param {Map|object|Array} defs
 * @param {string} factionId
 * @param {"units"|"buildings"|null} [kind]
 * @returns {object[]}
 */
export function rosterForFaction(defs, factionId, kind = null) {
    if (defs instanceof Map) {
        let byKey = rosterMapCache.get(defs);
        if (!byKey) {
            byKey = new Map();
            rosterMapCache.set(defs, byKey);
        }
        const key = `${factionId || ""}:${kind || ""}`;
        const hit = byKey.get(key);
        if (hit && hit.values.length === defs.size) {
            let i = 0;
            let same = true;
            for (const val of defs.values()) {
                if (hit.values[i++] !== val) {
                    same = false;
                    break;
                }
            }
            if (same) return [...hit.list];
        }
        const values = [...defs.values()];
        const available = values.filter((def) => isAvailableToFaction(def, factionId));
        const replaced = replacedIdsForFaction(available, factionId, kind);
        const list = available.filter((def) => !replaced.has(def.id));
        byKey.set(key, { values, list });
        return [...list];
    }
    const available = valuesOf(defs).filter((def) => isAvailableToFaction(def, factionId));
    const replaced = replacedIdsForFaction(available, factionId, kind);
    return available.filter((def) => !replaced.has(def.id));
}

/**
 * Resolve a shared role id (or literal id) to the id this faction actually
 * builds from `defs`, or `null` when the faction lacks it.
 */
export function resolveForFaction(id, kind, factionId, defs) {
    if (!id) return null;
    if (!defs) return id;
    const list = rosterForFaction(defs, factionId, kind);
    const direct = list.find((def) => def.id === id);
    if (direct) return direct.id;
    const matched = list.find((def) => roleOf(def, defs, factionId, kind) === id || coveredIdOf(def, factionId, kind) === id);
    return matched ? matched.id : null;
}

/**
 * Pick the faction's own building with `capability` (preferring non-stand-in
 * entries when a faction defines its own).
 */
export function findBuildingForFaction(buildingDefs, factionId, capability) {
    const roster = rosterForFaction(buildingDefs, factionId, "buildings");
    const matching = roster.filter((def) => hasBuildingCapability(def, capability));
    return matching.find((def) => def.buildMenu !== false && def.factions?.length === 1)
        ?? matching.find((def) => def.buildMenu !== false)
        ?? matching[0]
        ?? null;
}

/** Pick the faction's own unit with `capability`. */
export function findUnitForFaction(unitDefs, factionId, capability) {
    const roster = rosterForFaction(unitDefs, factionId, "units");
    return roster.find((def) => hasUnitCapability(def, capability)) ?? null;
}

/** Headquarters building id for `factionId`, falling back to `"hq"`. */
export function headquartersIdForFaction(buildingDefs, factionId) {
    return findBuildingForFaction(buildingDefs, factionId, "headquarters")?.id ?? "hq";
}

/**
 * Cargo drop-off building ids for `factionId`, preferring dedicated drop-offs
 * (e.g. refinery / ore-works) before headquarters.
 */
export function dropoffTypesForFaction(buildingDefs, factionId) {
    const roster = rosterForFaction(buildingDefs, factionId, "buildings")
        .filter((def) => hasBuildingCapability(def, "dropoff"));
    if (roster.length === 0) return ["refinery", "hq"];
    const nonHq = roster.filter((def) => !hasBuildingCapability(def, "headquarters")).map((def) => def.id);
    const hq = roster.filter((def) => hasBuildingCapability(def, "headquarters")).map((def) => def.id);
    return [...nonHq, ...hq];
}

/**
 * Starting unit ids for `factionId`: builder, mobile mine, mine truck
 * resolved to that faction's own definitions when present.
 */
export function startingLoadoutForFaction(unitDefs, factionId) {
    const builder = findUnitForFaction(unitDefs, factionId, "builder")?.id ?? "builder";
    const mine = findUnitForFaction(unitDefs, factionId, "mobile-mine")?.id ?? "mobile-mine";
    const truck = findUnitForFaction(unitDefs, factionId, "mine-truck")?.id ?? "mine-truck";
    return [builder, mine, truck];
}
