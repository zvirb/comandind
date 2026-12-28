/**
 * Validation of the game data files in `public/assets/data` against the
 * schemas in `src/data/schemas`, plus the cross-file id checks (a unit's
 * weapon must exist in weapons.json, and so on).
 *
 * Plain logic with no PIXI or DOM access so it can be unit tested in Node.
 */
import unitSchema from "./schemas/unit.schema.json";
import buildingSchema from "./schemas/building.schema.json";
import weaponSchema from "./schemas/weapon.schema.json";
import warheadSchema from "./schemas/warhead.schema.json";
import armourSchema from "./schemas/armour.schema.json";
import factionSchema from "./schemas/faction.schema.json";
import rulesSchema from "./schemas/rules.schema.json";
import emotionsSchema from "./schemas/emotions.schema.json";
import townRulesSchema from "./schemas/town-rules.schema.json";
import { validateSchema, show } from "./schemaValidator.js";
import { lockedCostErrors } from "../ecs/building/techTree.js";
import { fireRate, formatCombatItemTooltip, weaponAccurateRange, weaponFieldErrors } from "../ecs/combat/weapons.js";
import { missingArmourErrors } from "../ecs/combat/damage.js";

/** Ids: lower-case words joined by `-` (`main-tank`), or camelCase faction ids (`factionA`). */
export const ID_PATTERN = /^[A-Za-z][A-Za-z0-9]*(-[a-z0-9]+)*$/;

/**
 * Every data file, in load order. `collection: true` files are `{ id: definition }`
 * maps checked entry by entry; `rules`, `emotions` and `town-rules` are single objects.
 */
export const DATA_SCHEMAS = Object.freeze({
    units: { schema: unitSchema, collection: true },
    buildings: { schema: buildingSchema, collection: true },
    weapons: { schema: weaponSchema, collection: true },
    warheads: { schema: warheadSchema, collection: true },
    armour: { schema: armourSchema, collection: true },
    factions: { schema: factionSchema, collection: true },
    rules: { schema: rulesSchema, collection: false },
    emotions: { schema: emotionsSchema, collection: false },
    "town-rules": { schema: townRulesSchema, collection: false }
});

export const SCHEMA_FILES = Object.freeze(Object.keys(DATA_SCHEMAS));

function emotionCrossFieldErrors(data) {
    const out = [];
    if (data?.bounds && Number.isInteger(data.bounds.min) && Number.isInteger(data.bounds.max)) {
        if (data.bounds.min >= data.bounds.max) {
            out.push({ path: "bounds.min", message: `must be less than bounds.max (${data.bounds.max}), got ${data.bounds.min}` });
        }
    }
    if (data?.steadyNerve && Number.isInteger(data.steadyNerve.minPercent) && Number.isInteger(data.steadyNerve.maxPercent)) {
        if (data.steadyNerve.minPercent > data.steadyNerve.maxPercent) {
            out.push({ path: "steadyNerve.minPercent", message: `must be at most steadyNerve.maxPercent (${data.steadyNerve.maxPercent}), got ${data.steadyNerve.minPercent}` });
        }
    }
    return out;
}

export function townRulesCrossFieldErrors(data) {
    const out = [];
    const sizes = data?.sizes;
    if (!isPlainObject(sizes)) return out;
    for (const [sizeId, spec] of Object.entries(sizes)) {
        if (sizeId.startsWith("_") || !isPlainObject(spec)) continue;
        const shares = spec.categorySharesPercent;
        if (isPlainObject(shares)) {
            const values = Object.entries(shares)
                .filter(([k]) => !k.startsWith("_"))
                .map(([, v]) => v);
            if (values.every((v) => Number.isInteger(v))) {
                const total = values.reduce((sum, v) => sum + v, 0);
                if (total !== 100) {
                    out.push({
                        path: `sizes.${sizeId}.categorySharesPercent`,
                        message: `must sum to 100, got ${total}`
                    });
                }
            }
            const minHomes = sizeId === "major-city" ? 40 : 50;
            if (Number.isInteger(shares.homes) && shares.homes < minHomes) {
                out.push({
                    path: `sizes.${sizeId}.categorySharesPercent.homes`,
                    message: `must be at least ${minHomes}, got ${shares.homes}`
                });
            }
        }
        const b = spec.buildings;
        if (isPlainObject(b) && Number.isInteger(b.min) && Number.isInteger(b.typical) && Number.isInteger(b.max)) {
            if (b.min > b.typical || b.typical > b.max) {
                out.push({
                    path: `sizes.${sizeId}.buildings`,
                    message: `must satisfy min <= typical <= max, got ${b.min}/${b.typical}/${b.max}`
                });
            }
        }
        if (isPlainObject(spec.requiredCounts)) {
            for (const [key, range] of Object.entries(spec.requiredCounts)) {
                if (key.startsWith("_") || !isPlainObject(range)) continue;
                if (Number.isInteger(range.min) && Number.isInteger(range.max) && range.min > range.max) {
                    out.push({
                        path: `sizes.${sizeId}.requiredCounts.${key}`,
                        message: `min (${range.min}) must be at most max (${range.max})`
                    });
                }
            }
        }
        const nightRange = spec.population?.midnightOutdoorRange;
        if (Array.isArray(nightRange) && nightRange.length === 2
            && Number.isInteger(nightRange[0]) && Number.isInteger(nightRange[1])
            && nightRange[0] > nightRange[1]) {
            out.push({
                path: `sizes.${sizeId}.population.midnightOutdoorRange`,
                message: `must satisfy [min, max] with min <= max, got [${nightRange[0]}, ${nightRange[1]}]`
            });
        }
    }
    return out;
}

function isPlainObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

function idsOf(raw) {
    if (!isPlainObject(raw)) return new Set();
    return new Set(Object.keys(raw).filter((id) => !id.startsWith("_")));
}

/**
 * Validate the raw parsed JSON of every data file.
 *
 * @param {Object<string, *>} raw - `{ units: {...}, buildings: {...}, ... }`
 * @returns {{file: string, path: string, message: string}[]} empty when valid
 */
export function validateGameData(raw = {}) {
    const errors = [];
    const refs = {};
    for (const name of SCHEMA_FILES) {
        if (DATA_SCHEMAS[name].collection) refs[name] = idsOf(raw[name]);
    }

    for (const [name, { schema, collection }] of Object.entries(DATA_SCHEMAS)) {
        const file = `${name}.json`;
        const data = raw[name];
        if (data === undefined) {
            errors.push({ file, path: "", message: "file is missing" });
            continue;
        }
        if (!isPlainObject(data)) {
            errors.push({ file, path: "", message: `must be a JSON object, got ${Array.isArray(data) ? "array" : show(data)}` });
            continue;
        }

        if (!collection) {
            for (const error of validateSchema(data, schema, { refs })) errors.push({ file, ...error });
            if (name === "emotions") {
                for (const error of emotionCrossFieldErrors(data)) errors.push({ file, ...error });
            }
            if (name === "town-rules") {
                for (const error of townRulesCrossFieldErrors(data)) errors.push({ file, ...error });
            }
            continue;
        }

        if (refs[name].size === 0) {
            errors.push({ file, path: "", message: "has no entries" });
        }
        for (const [id, definition] of Object.entries(data)) {
            if (id.startsWith("_")) continue;
            if (!ID_PATTERN.test(id)) {
                errors.push({ file, path: id, message: "is not a valid id (use lower-case words joined by '-', e.g. main-tank)" });
            }
            for (const error of validateSchema(definition, schema, { path: id, refs })) errors.push({ file, ...error });
            if (name === "units" || name === "buildings") {
                for (const { path, message } of lockedCostErrors(definition, raw.rules?.resources)) {
                    errors.push({ file, path: `${id}.${path}`, message });
                }
            }
            if (name === "weapons") {
                for (const { path, message } of weaponFieldErrors(definition)) errors.push({ file, path: `${id}.${path}`, message });
            }
            if (name === "warheads") {
                for (const { path, message } of missingArmourErrors(definition, refs.armour)) errors.push({ file, path: `${id}.${path}`, message });
            }
        }
    }
    return errors;
}

/** One readable line per error: `units.json: main-tank.health must be at least 1, got 0`. */
export function formatDataError({ file, path, message }) {
    return path ? `${file}: ${path} ${message}` : `${file}: ${message}`;
}

export function formatDataErrors(errors, max = 20) {
    const lines = errors.slice(0, max).map(formatDataError);
    if (errors.length > max) lines.push(`...and ${errors.length - max} more`);
    return lines.join("\n");
}

/** Thrown at startup when data files fail validation; `errors` holds every problem found. */
export class DataValidationError extends Error {
    constructor(errors) {
        const count = errors.length;
        super(`Game data has ${count} problem${count === 1 ? "" : "s"}:\n${formatDataErrors(errors)}`);
        this.name = "DataValidationError";
        this.errors = errors;
    }
}

/**
 * Copy combat stats from a definition's weapon onto the definition so the rest
 * of the game can read `damage`, `range` (tiles) and `attackSpeed` (shots per
 * second) directly, and the whole weapon as `weaponInfo`. Unarmed definitions
 * get `damage: 0` and `weaponInfo: null`.
 *
 * @param {Map<string, object>} defs - normalized unit or building definitions
 * @param {Map<string, object>} weapons - normalized weapon definitions
 * @returns {Map<string, object>} new map; inputs are not changed
 */
export function resolveWeapons(defs, weapons) {
    const out = new Map();
    for (const [id, def] of defs) {
        const weapon = def.weapon ? weapons.get(def.weapon) : null;
        out.set(id, weapon
            ? {
                ...def,
                damage: weapon.damage,
                range: weapon.range,
                accurateRange: weaponAccurateRange(weapon),
                attackSpeed: fireRate(weapon),
                weaponInfo: weapon,
                text: def.text ?? formatCombatItemTooltip({ ...def, weaponInfo: weapon })
            }
            : { ...def, damage: 0, range: 0, attackSpeed: 0, weaponInfo: null });
    }
    return out;
}
