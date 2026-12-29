/**
 * EC56 — One vehicle-material transport table for road, rail, and sea.
 *
 * Pure deterministic ESM module (zero DOM, zero PIXI, zero bare `.json` imports).
 * `DEFAULT_MATERIAL_TRANSPORT` mirrors `public/assets/data/rules.json#materialTransport`
 * so headless callers and tests agree even before a custom `rules` object is passed.
 */

export const WAGON_KINDS = Object.freeze([
    "tank-wagon",
    "open-hopper-wagon",
    "closed-hopper-wagon",
    "flat-wagon",
    "cooled-wagon",
    "stock-wagon",
    "shielded-wagon",
    "tube-wagon",
    "closed-wagon"
]);

export const SEA_BOX_KINDS = Object.freeze([
    "open-box",
    "closed-box",
    "tank-frame",
    "bottle-frame",
    "shielded-box",
    "cooled-box",
    "slatted-box"
]);

export const ON_HIT_BEHAVIORS = Object.freeze([
    "crates",
    "fire",
    "crystal-leak",
    "animals-scatter",
    "vent"
]);

export const DEFAULT_MATERIAL_TRANSPORT = Object.freeze({
    steel: Object.freeze({ extractor: "mine-truck", truck: "goods-truck-flatbed", wagon: "flat-wagon", seaBox: "open-box", loadMethod: "crane", unloadMethod: "crane", onHit: "crates" }),
    copper: Object.freeze({ extractor: "mine-truck", truck: "goods-truck-flatbed", wagon: "flat-wagon", seaBox: "open-box", loadMethod: "crane", unloadMethod: "crane", onHit: "crates" }),
    concrete: Object.freeze({ extractor: "mine-truck", truck: "goods-truck-closed-hopper", wagon: "closed-hopper-wagon", seaBox: "closed-box", loadMethod: "auger", unloadMethod: "auger", onHit: "crates" }),
    diesel: Object.freeze({ extractor: "oil-tanker", truck: "oil-tanker", wagon: "tank-wagon", seaBox: "tank-frame", loadMethod: "hose", unloadMethod: "hose", onHit: "fire" }),
    helium: Object.freeze({ extractor: "oil-tanker-bottles", truck: "oil-tanker-bottles", wagon: "tube-wagon", seaBox: "bottle-frame", loadMethod: "hose", unloadMethod: "hose", onHit: "vent" }),
    crystal: Object.freeze({ extractor: "harvester", truck: "goods-truck-shielded", wagon: "shielded-wagon", seaBox: "shielded-box", loadMethod: "shielded-crane", unloadMethod: "shielded-crane", onHit: "crystal-leak" }),
    food: Object.freeze({ extractor: "food-harvester", truck: "goods-truck-cooled", wagon: "cooled-wagon", seaBox: "cooled-box", loadMethod: "hands-crane", unloadMethod: "hands-crane", onHit: "crates" }),
    plastics: Object.freeze({ extractor: "goods-truck-closed", truck: "goods-truck-closed", wagon: "closed-wagon", seaBox: "closed-box", loadMethod: "crane", unloadMethod: "crane", onHit: "crates" }),
    "iron-ore": Object.freeze({ extractor: "mine-truck", truck: "mine-truck", wagon: "open-hopper-wagon", seaBox: "open-box", loadMethod: "tip", unloadMethod: "tip", onHit: "crates" }),
    "copper-ore": Object.freeze({ extractor: "mine-truck", truck: "mine-truck", wagon: "open-hopper-wagon", seaBox: "open-box", loadMethod: "tip", unloadMethod: "tip", onHit: "crates" }),
    stone: Object.freeze({ extractor: "mine-truck", truck: "mine-truck", wagon: "open-hopper-wagon", seaBox: "open-box", loadMethod: "tip", unloadMethod: "tip", onHit: "crates" }),
    grain: Object.freeze({ extractor: "food-harvester", truck: "goods-truck-closed-hopper", wagon: "closed-hopper-wagon", seaBox: "closed-box", loadMethod: "tip", unloadMethod: "tip", onHit: "crates" }),
    animals: Object.freeze({ extractor: "food-harvester", truck: "goods-truck-slatted", wagon: "stock-wagon", seaBox: "slatted-box", loadMethod: "ramp", unloadMethod: "ramp", onHit: "animals-scatter" }),
    crates: Object.freeze({ extractor: "goods-truck-closed", truck: "goods-truck-closed", wagon: "closed-wagon", seaBox: "closed-box", loadMethod: "hands-crane", unloadMethod: "hands-crane", onHit: "crates" })
});

const WAGON_ALIASES = Object.freeze({
    tank: "tank-wagon",
    flat: "flat-wagon",
    cooled: "cooled-wagon",
    shielded: "shielded-wagon",
    stock: "stock-wagon",
    tube: "tube-wagon",
    closed: "closed-wagon",
    "open-hopper": "open-hopper-wagon",
    "closed-hopper": "closed-hopper-wagon"
});

/** Normalize short wagon aliases (e.g. `"tank"` -> `"tank-wagon"`). */
export function normalizeWagonKind(wagonKind) {
    if (!wagonKind || typeof wagonKind !== "string") return "freight";
    const key = wagonKind.trim().toLowerCase();
    return WAGON_ALIASES[key] ?? key;
}

/** Return the active material transport table from `rules.materialTransport` or the default mirror. */
export function getMaterialTransportTable(rules = null) {
    if (rules?.materialTransport && typeof rules.materialTransport === "object") {
        return rules.materialTransport;
    }
    return DEFAULT_MATERIAL_TRANSPORT;
}

/** Return the full transport rule for `material`, or `null` if unknown. */
export function transportRuleFor(material, rules = null) {
    if (!material || typeof material !== "string") return null;
    const table = getMaterialTransportTable(rules);
    return Object.hasOwn(table, material) ? table[material] : null;
}

/** Road truck body id for carrying `material`. */
export function truckKindForMaterial(material, rules = null) {
    return transportRuleFor(material, rules)?.truck ?? null;
}

/** Rail wagon kind for carrying `material`. */
export function wagonKindForMaterial(material, rules = null) {
    return transportRuleFor(material, rules)?.wagon ?? null;
}

/** Sea container box kind for carrying `material`. */
export function seaBoxKindForMaterial(material, rules = null) {
    return transportRuleFor(material, rules)?.seaBox ?? null;
}

/** On-hit hazard behaviour when a loaded carrier of `material` is destroyed. */
export function onHitBehaviorFor(material, rules = null) {
    return transportRuleFor(material, rules)?.onHit ?? "crates";
}

/**
 * True when `wagonKind` may legally carry `material`.
 * Legacy untyped `"freight"` wagons are permitted only when explicitly allowed
 * for pre-EC56 save migration (`allowLegacyFreight: true`).
 */
export function canWagonCarryMaterial(wagonKind, material, rules = null, { allowLegacyFreight = false } = {}) {
    const rule = transportRuleFor(material, rules);
    if (!rule) return false;
    const norm = normalizeWagonKind(wagonKind);
    if (norm === "freight") return Boolean(allowLegacyFreight);
    return norm === rule.wagon;
}

/** True when `boxKind` may legally carry `material` aboard a container ship. */
export function canSeaBoxCarryMaterial(boxKind, material, rules = null) {
    const rule = transportRuleFor(material, rules);
    if (!rule || !boxKind) return false;
    return String(boxKind).trim().toLowerCase() === rule.seaBox;
}

/**
 * True when a road vehicle (`truckKind`) may legally carry `material`.
 * Supports unit ids (`"mine-truck"`, `"oil-tanker"`, `"harvester"`, `"food-harvester"`)
 * matched against either `rule.extractor` or `rule.truck` (and `oil-tanker` accepts
 * co-extracted `helium` bottles).
 */
export function canTruckCarryMaterial(truckKind, material, rules = null) {
    const rule = transportRuleFor(material, rules);
    if (!rule || !truckKind) return false;
    const norm = String(truckKind).trim().toLowerCase();
    if (norm === rule.truck || norm === rule.extractor) return true;
    if (norm === "oil-tanker" && (material === "diesel" || material === "helium")) return true;
    return false;
}

/** List all materials compatible with `wagonKind`. */
export function materialsForWagonKind(wagonKind, rules = null) {
    const norm = normalizeWagonKind(wagonKind);
    const table = getMaterialTransportTable(rules);
    return Object.entries(table)
        .filter(([, rule]) => rule?.wagon === norm)
        .map(([material]) => material);
}

/**
 * Validate that every material in `requiredMaterials` has a complete road, rail,
 * and sea transport entry with valid wagon/box/onHit kinds.
 */
export function validateMaterialTransportCoverage(rules = null, requiredMaterials = Object.keys(DEFAULT_MATERIAL_TRANSPORT)) {
    const table = getMaterialTransportTable(rules);
    const missing = [];
    const invalid = [];

    for (const mat of requiredMaterials) {
        const entry = table[mat];
        if (!entry || typeof entry !== "object") {
            missing.push(mat);
            continue;
        }
        if (!entry.truck || !entry.extractor || !entry.loadMethod || !entry.unloadMethod) {
            invalid.push(`${mat}: missing truck/extractor/load/unload`);
        }
        if (!WAGON_KINDS.includes(entry.wagon)) {
            invalid.push(`${mat}: unknown wagon "${entry.wagon}"`);
        }
        if (!SEA_BOX_KINDS.includes(entry.seaBox)) {
            invalid.push(`${mat}: unknown seaBox "${entry.seaBox}"`);
        }
        if (!ON_HIT_BEHAVIORS.includes(entry.onHit)) {
            invalid.push(`${mat}: unknown onHit "${entry.onHit}"`);
        }
    }

    return {
        ok: missing.length === 0 && invalid.length === 0,
        missing,
        invalid
    };
}
