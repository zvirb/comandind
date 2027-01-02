/**
 * Pure helpers for game data (units, buildings, factions, rules).
 *
 * Everything here is plain logic with no PIXI or DOM access so it can be unit
 * tested in Node. Ids are placeholders until the faction identity sheets land:
 * factions are `factionA` / `factionB` / `factionC`, the harvestable is `resource`, and
 * units and buildings use roster role ids such as `main-tank` or `hq`.
 */
import { joinedSpriteId } from "./wallShapes.js";
import { ROSTER_1950 } from "./roster1950.js";
import { coveredIdOf } from "./capabilities.js";
import { BASE_URL } from "../utils/buildInfo.js";
export * from "./capabilities.js";

export const FACTION_IDS = Object.freeze(["factionA", "factionB", "factionC"]);
export const NEUTRAL_FACTION = "neutral";
/** Civilian (town mayor) player faction: playable in skirmish, but not one of the three armies in `FACTION_IDS`. */
export const CIVILIAN_FACTION = "civilian";
export const RESOURCE_ID = "resource";
export const COMMODITY_IDS = Object.freeze([
    "food",
    "concrete",
    "steel",
    "diesel",
    "copper",
    "crystal",
    "plastics",
    "helium"
]);
export const MINEABLE_RESOURCE_IDS = Object.freeze([
    "concrete",
    "steel",
    "diesel",
    "copper",
    "helium"
]);
export const ENERGY_IDS = Object.freeze(["dirty-energy", "clean-energy"]);
export const RESOURCE_IDS = Object.freeze([...COMMODITY_IDS, ...ENERGY_IDS]);
export const DATA_BASE_PATH = `${BASE_URL}assets/data`;
export const DATA_FILES = Object.freeze(["units", "buildings", "weapons", "warheads", "armour", "factions", "rules", "emotions", "town-rules"]);

const FALLBACK_COLOR = 0x9ca3af;

/**
 * Turn a raw `{ id: {...} }` JSON object into a Map of definitions.
 * Keys starting with `_` (notes, metadata) are skipped and each definition
 * gets its own `id` field.
 */
export function normalizeDefinitions(raw) {
    const defs = new Map();
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return defs;
    for (const [id, value] of Object.entries(raw)) {
        if (id.startsWith("_") || !value || typeof value !== "object") continue;
        defs.set(id, { ...value, id });
    }
    return defs;
}

/** Definitions available to a faction (no `factions` list means everyone). */
export function definitionsForFaction(defs, factionId) {
    const out = [];
    for (const def of defs.values()) {
        if (!Array.isArray(def.factions) || def.factions.includes(factionId)) out.push(def);
    }
    return out;
}

/** Merge `def.factionOverrides[factionId]` over a shared definition without mutating it. */
export function definitionForFaction(def, factionId) {
    if (!def || typeof def !== "object") return def ?? null;
    const { factionOverrides, ...base } = def;
    const override = factionId ? factionOverrides?.[factionId] : null;
    if (!override || typeof override !== "object") return base;
    return {
        ...base,
        ...override,
        ...(base.costs || override.costs ? { costs: { ...(base.costs || {}), ...(override.costs || {}) } } : {}),
        ...(base.effects || override.effects ? { effects: { ...(base.effects || {}), ...(override.effects || {}) } } : {}),
        ...(base.tooltip || override.tooltip ? { tooltip: { ...(base.tooltip || {}), ...(override.tooltip || {}) } } : {})
    };
}

/** `#rrggbb` (or a number) to a PIXI-style 0xRRGGBB number. */
export function parseColor(value, fallback = FALLBACK_COLOR) {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value !== "string") return fallback;
    const match = /^#?([0-9a-f]{6})$/i.exec(value.trim());
    return match ? parseInt(match[1], 16) : fallback;
}

/** 0xRRGGBB number to `#rrggbb`. */
export function colorToHex(color) {
    return `#${(color >>> 0).toString(16).padStart(6, "0").slice(-6)}`;
}

/** Name of the drawing set for the 1950s base game. Drawings without a set in their id are the 2050 ones. */
export const BASE_GAME_ART = "1950";

/**
 * Sprite id used by the graphics rows: `factionA` + `main-tank` -> `a-main-tank`,
 * and with the 1950s set `a-1950-line-tank` (docs/gameplay/units-1950.md).
 */
export function spriteIdFor(factionId, entityId, artSet = "") {
    const match = /^faction([A-Z])$/.exec(factionId || "");
    const prefix = match ? match[1].toLowerCase() : "n";
    return artSet ? `${prefix}-${artSet}-${entityId}` : `${prefix}-${entityId}`;
}

/** 1950s sprite ids that a match draws in place of each shared one: `a-main-tank` -> `a-1950-line-tank` (see roster1950.js). */
const STAND_INS_1950 = new Map(Object.entries(ROSTER_1950).flatMap(([prefix, kinds]) => Object.values(kinds).flatMap((entries) => Object.entries(entries)
    .filter(([, entry]) => entry.covers)
    .map(([id, { covers }]) => [`${prefix}-${covers}`, `${prefix}-${BASE_GAME_ART}-${id}`]))));

/**
 * The sprites that can stand for a unit or building in a 1950s match, best first:
 * explicit `def.spriteId`, the 1950s drawing that covers it, a 1950s drawing with
 * its own id, the 2050 drawing with its own id, and the 2050 drawing for its
 * covered/like role until its own 1950s drawing exists, and last the drawings of
 * the unit it borrows from (`def.standIn`).
 */
export function matchSpriteIds(factionId, entityId, def = null) {
    const shared = spriteIdFor(factionId, entityId);
    const match = /^faction([A-Z])$/.exec(factionId || "");
    const prefix = match ? match[1].toLowerCase() : null;
    const fallbackRole = coveredIdOf({ ...(def || {}), id: entityId }, factionId)
        || (prefix ? ROSTER_1950[prefix]?.units?.[entityId]?.like : null);
    const fallbackSprite = fallbackRole && fallbackRole !== entityId ? spriteIdFor(factionId, fallbackRole) : null;
    const ids = [...new Set([
        def?.effects?.isGate ? spriteIdFor(factionId, entityId, BASE_GAME_ART) : null, // `spriteId` of a gate is its wall's
        def?.spriteId,
        typeof entityId === "string" && entityId.startsWith("n-") ? entityId : null,
        STAND_INS_1950.get(shared),
        spriteIdFor(factionId, entityId, BASE_GAME_ART),
        shared,
        fallbackSprite,
        ...(def?.standIn ? matchSpriteIds(factionId, def.standIn.unit) : [])
    ].filter(Boolean))];
    // A wall's drawing with every way to join comes before the one with a single picture (GV111). A gate that has no sheet
    // of its own yet, which is the first here, borrows its wall's
    const isWall = entityId === "wall" || def?.effects?.wallFamily;
    return isWall ? ids.flatMap((id, i) => (def?.effects?.isGate && i === 0 ? [id] : [joinedSpriteId(id), id])) : ids;
}

/**
 * Another side's drawings of the same unit or building, to use with this side's
 * team colour when this side has none of its own (B31): its 1950s one, then its 2050 one.
 */
export function otherSideSpriteIds(factionId, entityId) {
    if (!FACTION_IDS.includes(factionId) || typeof entityId !== "string" || entityId.startsWith("n-")) return [];
    return FACTION_IDS.filter((other) => other !== factionId)
        .flatMap((other) => [spriteIdFor(other, entityId, BASE_GAME_ART), spriteIdFor(other, entityId)]);
}

/** The tint (0xRRGGBB) of a drawing borrowed from another unit; white when `spriteId` is the unit's own. */
export function standInTint(factionId, def, spriteId) {
    const borrowed = def?.standIn && matchSpriteIds(factionId, def.standIn.unit).includes(spriteId);
    return borrowed ? parseInt(def.standIn.tint.slice(1), 16) : 0xffffff;
}

/**
 * Describe the coloured placeholder shape drawn for an entity until its
 * graphics row lands.
 *
 * @param {"unit"|"building"|"resource"} kind
 * @param {object} def - the unit/building definition (may be partial)
 * @param {number} color - faction colour as 0xRRGGBB
 * @param {number} tileSize - pixels per map tile (buildings use their footprint)
 */
export function placeholderShape(kind, def = {}, color = FALLBACK_COLOR, tileSize = 24) {
    const label = def.id || kind;
    if (kind === "building") {
        const w = Math.max(1, def.width || 1) * tileSize;
        const h = Math.max(1, def.height || 1) * tileSize;
        return { shape: "rect", width: w, height: h, color, label };
    }
    if (kind === "resource") {
        return { shape: "diamond", width: tileSize, height: tileSize, color, label };
    }
    switch (def.class) {
        case "infantry":
            return { shape: "circle", width: 12, height: 12, color, label };
        case "air":
            return { shape: "triangle", width: 22, height: 22, color, label };
        default:
            if (def.size) {
                return {
                    shape: "rect",
                    width: Math.round(def.size.length * tileSize),
                    height: Math.round(def.size.width * tileSize),
                    color,
                    label
                };
            }
            return { shape: "rect", width: 22, height: 16, color, label };
    }
}

/** 1x1 buildings that stand up tall and thin: they get a pole, not a building site. */
const MAST_IDS = /(pylon|mast|tower|pole|antenna|aerial|lamp|searchlight|balloon)/;

/**
 * What the stand-in for something without a drawing looks like (B31), in game
 * pixels: a building site of its ground plan, a pole for a mast, a covered
 * vehicle on wheels, a boat under a tarpaulin, a soldier or an aircraft.
 * No text: the name shows when it is pointed at.
 *
 * @param {"unit"|"building"} kind
 * @returns {{form: "site"|"mast"|"vehicle"|"boat"|"soldier"|"aircraft", width: number, height: number}}
 */
export function standInShape(kind, def = {}, tileSize = 24) {
    if (kind === "building") {
        const across = Math.max(1, def.width || 1);
        const down = Math.max(1, def.height || 1);
        const mast = across === 1 && down === 1 && MAST_IDS.test(def.id || "");
        return { form: mast ? "mast" : "site", width: across * tileSize, height: down * tileSize };
    }
    if (def.class === "infantry" || def.movementClass === "infantry") return { form: "soldier", width: 10, height: 14 };
    if (def.class === "air" || def.movementClass === "air") return { form: "aircraft", width: 24, height: 24 };
    const length = def.size ? Math.max(8, Math.round(def.size.length * tileSize)) : 22;
    const width = def.size ? Math.max(6, Math.round(def.size.width * tileSize)) : 16;
    return { form: def.movementClass === "naval" ? "boat" : "vehicle", width: length, height: width };
}

/**
 * Whether a page shows the plain named squares instead of stand-ins: the debug pages
 * (`?debug=sprites`, `?debug=ui` and the like) do; a match with the cheat console (`?debug=1`) doesn't.
 */
export function wantsPlainPlaceholders(search = typeof window !== "undefined" ? window.location?.search ?? "" : "") {
    const debug = new URLSearchParams(search).get("debug");
    return debug !== null && debug !== "1";
}

/**
 * Canvas layout for a placeholder with its id written on it. Wide shapes hold
 * the label; for small ones it goes underneath, and the canvas grows evenly
 * on both sides so the shape stays centred on the entity.
 *
 * @param {{width:number,height:number}} shape
 * @param {number} labelWidth - measured text width
 * @param {number} fontSize
 */
export function placeholderLayout({ width, height }, labelWidth, fontSize) {
    if (labelWidth + 4 <= width && fontSize + 4 <= height) {
        return { width, height, labelX: width / 2, labelY: height / 2 };
    }
    const canvasWidth = Math.max(width, Math.ceil(labelWidth) + 2);
    const canvasHeight = height + 2 * (fontSize + 3);
    return {
        width: canvasWidth,
        height: canvasHeight,
        labelX: canvasWidth / 2,
        labelY: canvasHeight - fontSize / 2 - 1
    };
}

/** Cache key for a placeholder texture. */
export function placeholderKey(kind, id, factionId) {
    return `placeholder:${kind}:${id}:${factionId || NEUTRAL_FACTION}`;
}

/** Movement class of a unit definition: its own `movementClass`, or the usual one for its class. */
export function movementClassOf(unitInfo) {
    if (unitInfo.movementClass) return unitInfo.movementClass;
    return unitInfo.class === "infantry" || unitInfo.class === "air" ? unitInfo.class : "tracked";
}

/** Length and width in tiles where this faction's version of a unit is an airship, else null. */
export function airshipSizeOf(unitInfo, faction) {
    const { factions = [], ...size } = unitInfo?.airship ?? {};
    return factions.includes(faction) ? size : null;
}

/** Tiles of free ground a unit needs from side to side: a 2.5 tile wide vehicle takes a 3 tile gap, not a 2 tile one. */
export function navWidthOf(unitInfo) {
    return unitInfo.navWidth || Math.max(1, Math.ceil(unitInfo.size?.width ?? 1));
}

/** Points of `speed` in units.json from which a vehicle counts as light, and up to which as heavy. */
const LIGHT_SPEED = 26;
const HEAVY_SPEED = 14;

/**
 * How heavy a vehicle feels (U27, docs/design-system/gameplay-feel.md section 3): degrees it turns a second, and
 * seconds to its full speed and to a stop. Its own values come first, then those of its weight, changed by its side.
 * Soldiers and ships get zeros: they turn and start in ways of their own.
 */
export function handlingOf(unitInfo, faction, rules) {
    const table = rules?.vehicleHandling;
    const movementClass = movementClassOf(unitInfo);
    if (!table || !["tracked", "wheeled", "naval", "air"].includes(movementClass)) return { turnRate: 0, accelTime: 0, brakeTime: 0 };
    const usual = unitInfo.speed >= LIGHT_SPEED ? "light" : unitInfo.speed <= HEAVY_SPEED ? "heavy" : "medium";
    const weightKey = unitInfo.weight ?? (movementClass === "air" || movementClass === "naval" ? movementClass : usual);
    const base = table.weights[weightKey] ?? table.weights[usual];
    const side = table.factions[faction] ?? {};
    return {
        turnRate: unitInfo.turnRate ?? base.turnRate * (side.turnRate ?? 1),
        accelTime: unitInfo.accelTime ?? base.accelTime * (side.accelTime ?? 1),
        brakeTime: unitInfo.brakeTime ?? base.brakeTime * (side.brakeTime ?? 1)
    };
}

/**
 * Turret traverse, casemate arc, multi-turret mount layout, stationary fire
 * bonus/moving penalty, and per-unit flank armour settings for a unit (C15).
 */
export function turretHandlingOf(unitInfo, faction, rules) {
    const movementClass = movementClassOf(unitInfo);
    const isArmed = Boolean(unitInfo?.weapon) || (unitInfo?.damage ?? 0) > 0;
    const stationaryFire = unitInfo?.stationaryFire ? (() => {
        const { factionOverrides, ...baseSf } = unitInfo.stationaryFire;
        const override = factionOverrides?.[faction] ?? null;
        return override ? { ...baseSf, ...override } : { ...baseSf };
    })() : null;
    const flankArmour = unitInfo?.flankArmour ? { ...unitInfo.flankArmour } : null;

    if (!isArmed || unitInfo?.class === "infantry" || unitInfo?.class === "air" || movementClass === "air" || movementClass === "infantry") {
        return {
            hasTurret: false,
            turretTraverseRate: 0,
            fireArcDeg: 360,
            turrets: null,
            stationaryFire,
            flankArmour
        };
    }

    const table = rules?.vehicleHandling;
    const usual = unitInfo.speed >= LIGHT_SPEED ? "light" : unitInfo.speed <= HEAVY_SPEED ? "heavy" : "medium";
    const weightKey = unitInfo.weight ?? (movementClass === "naval" ? "naval" : usual);
    const base = table?.weights?.[weightKey] ?? table?.weights?.[usual] ?? {};
    const side = table?.factions?.[faction] ?? {};
    const defaultTraverse = (base.turretTraverseRate ?? 200) * (side.turretTraverseRate ?? 1);
    const turretTraverseRate = unitInfo.turretTraverseRate ?? defaultTraverse;

    const isCasemate = unitInfo.hasTurret === false
        || (Array.isArray(unitInfo.casemateFactions) && unitInfo.casemateFactions.includes(faction));
    const hasTurret = !isCasemate;
    const defaultCasemateArc = rules?.combat?.defaultCasemateArcDeg ?? 28;
    const fireArcDeg = isCasemate
        ? (unitInfo.fireArcDeg ?? defaultCasemateArc)
        : (unitInfo.hasTurret === true ? (unitInfo.fireArcDeg ?? 360) : 360);

    const turrets = hasTurret && Array.isArray(unitInfo.turrets) && unitInfo.turrets.length > 0
        ? unitInfo.turrets.map((mount, index) => ({
            id: mount.id || `turret-${index + 1}`,
            traverseRate: mount.traverseRate ?? turretTraverseRate,
            fireArcDeg: mount.fireArcDeg ?? 360,
            restAngleDeg: mount.restAngleDeg ?? 0,
            offsetX: mount.offsetX ?? 0,
            offsetY: mount.offsetY ?? 0,
            spriteId: mount.spriteId ?? null
        }))
        : null;

    return {
        hasTurret,
        turretTraverseRate: hasTurret ? turretTraverseRate : 0,
        fireArcDeg,
        turrets,
        stationaryFire,
        flankArmour
    };
}

