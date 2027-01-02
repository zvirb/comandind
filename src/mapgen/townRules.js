/**
 * Pure deterministic town layout rules, ratio calculator, and town checker.
 *
 * Reads all tuning numbers from `public/assets/data/town-rules.json` (TW01,
 * docs/gameplay/life-in-towns.md). No PIXI or DOM access so CV09, CV18,
 * TW02-TW12, and Node tests share the exact same logic.
 */
import townRulesSchema from "../data/schemas/town-rules.schema.json";
import { validateSchema } from "../data/schemaValidator.js";
import { DataValidationError, townRulesCrossFieldErrors } from "../data/dataValidation.js";
import { checkOldQuarter } from "./oldQuarterLayout.js";

export const TOWN_SIZES = Object.freeze(["hamlet", "village", "small-town", "big-town", "major-city"]);
export const TOWN_CLIMATES = Object.freeze(["temperate", "desert", "winter", "wetland"]);
export const TOWN_ERAS = Object.freeze(["1950", "2050"]);
export const TOWN_CONDITIONS = Object.freeze(["normal", "hungry", "dark", "shot-at", "abandoned"]);
export const TOWN_CATEGORIES = Object.freeze([
    "homes",
    "shopsAndInns",
    "workFarmsAndStores",
    "publicAndFaith",
    "daysOut"
]);

export const DIRTY_WORK_ROLES = Object.freeze([
    "coal-plant",
    "gasworks",
    "waste-plant",
    "factory",
    "steelworks",
    "chemical-works",
    "scrapyard",
    "fuel-depot",
    "rail-yard",
    "dirty-work"
]);

const DIRTY_WORK_SET = new Set(DIRTY_WORK_ROLES);

const ROLE_ALIASES = Object.freeze({
    home: "home",
    house: "home",
    cottage: "home",
    chalet: "home",
    farmhouse: "home",
    "row-house": "home",
    "courtyard-home": "home",
    tenement: "home",
    flat: "home",
    flats: "home",
    apartment: "home",
    villa: "home",
    "town-hall": "town-hall",
    "village-hall": "town-hall",
    "council-hall": "town-hall",
    talamt: "town-hall",
    church: "faith",
    chapel: "faith",
    mosque: "faith",
    "friday-mosque": "faith",
    temple: "faith",
    cathedral: "faith",
    "grand-mosque": "faith",
    faith: "faith",
    well: "water-supply",
    "street-tap": "water-supply",
    cistern: "water-supply",
    fountain: "water-supply",
    "water-tower": "water-supply",
    waterworks: "water-supply",
    "water-supply": "water-supply",
    school: "school",
    "primary-school": "school",
    "fire-station": "fire-station",
    "hand-pump": "hand-pump",
    "police-station": "police-station",
    clinic: "clinic",
    hospital: "hospital",
    shop: "shop",
    baker: "shop",
    bakery: "shop",
    grocer: "shop",
    chemist: "shop",
    butcher: "shop",
    barber: "shop",
    bank: "bank",
    "post-office": "post-office",
    market: "market",
    "covered-market": "market",
    cafe: "cafe",
    inn: "inn",
    hotel: "inn",
    cinema: "cinema",
    theatre: "cinema",
    park: "park",
    garden: "garden",
    playground: "park",
    "sports-ground": "sports-ground",
    zoo: "zoo",
    "amusement-park": "amusement-park",
    stadium: "stadium",
    opera: "opera",
    parliament: "parliament",
    university: "university",
    airport: "airport",
    airfield: "airfield",
    "main-station": "main-station",
    "rail-station": "main-station",
    farm: "farm",
    barn: "barn",
    windmill: "windmill",
    warehouse: "warehouse",
    cemetery: "cemetery",
    "camp-site": "camp-site",
    "coal-plant": "coal-plant",
    "coal-store": "coal-plant",
    gasworks: "gasworks",
    "waste-plant": "waste-plant",
    factory: "factory",
    steelworks: "steelworks",
    "chemical-works": "chemical-works",
    scrapyard: "scrapyard",
    "fuel-depot": "fuel-depot",
    "repair-yard": "fuel-depot",
    "rail-yard": "rail-yard",
    "dirty-work": "dirty-work",
    quay: "quay",
    pier: "quay",
    "boat-shed": "boat-shed",
    "net-loft": "boat-shed",
    "customs-house": "customs-house",
    "ferry-port": "ferry-port",
    lighthouse: "lighthouse"
});

const WATERFRONT_ROLES = new Set(["quay", "boat-shed", "customs-house", "ferry-port", "lighthouse"]);

const ROLE_TO_CATEGORY = Object.freeze({
    home: "homes",
    shop: "shopsAndInns",
    bank: "shopsAndInns",
    "post-office": "shopsAndInns",
    market: "shopsAndInns",
    cafe: "shopsAndInns",
    inn: "shopsAndInns",
    "town-hall": "publicAndFaith",
    faith: "publicAndFaith",
    "water-supply": "publicAndFaith",
    school: "publicAndFaith",
    "fire-station": "publicAndFaith",
    "hand-pump": "publicAndFaith",
    "police-station": "publicAndFaith",
    clinic: "publicAndFaith",
    hospital: "publicAndFaith",
    parliament: "publicAndFaith",
    university: "publicAndFaith",
    cemetery: "publicAndFaith",
    park: "daysOut",
    garden: "daysOut",
    cinema: "daysOut",
    "sports-ground": "daysOut",
    zoo: "daysOut",
    "amusement-park": "daysOut",
    stadium: "daysOut",
    opera: "daysOut",
    "camp-site": "daysOut",
    farm: "workFarmsAndStores",
    barn: "workFarmsAndStores",
    windmill: "workFarmsAndStores",
    warehouse: "workFarmsAndStores",
    airfield: "workFarmsAndStores",
    airport: "workFarmsAndStores",
    "main-station": "workFarmsAndStores",
    "coal-plant": "workFarmsAndStores",
    gasworks: "workFarmsAndStores",
    "waste-plant": "workFarmsAndStores",
    factory: "workFarmsAndStores",
    steelworks: "workFarmsAndStores",
    "chemical-works": "workFarmsAndStores",
    scrapyard: "workFarmsAndStores",
    "fuel-depot": "workFarmsAndStores",
    "rail-yard": "workFarmsAndStores",
    "dirty-work": "workFarmsAndStores",
    quay: "workFarmsAndStores",
    "boat-shed": "workFarmsAndStores",
    "customs-house": "workFarmsAndStores",
    "ferry-port": "workFarmsAndStores",
    lighthouse: "workFarmsAndStores"
});

const NIGHT_PHASES = new Set(["evening", "night", "midnight"]);

/** Validate raw town-rules.json content against schema and cross-field rules. */
export function validateTownRulesData(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        return [{ file: "town-rules.json", path: "", message: "must be a JSON object" }];
    }
    const errors = validateSchema(data, townRulesSchema).map((err) => ({ file: "town-rules.json", ...err }));
    for (const err of townRulesCrossFieldErrors(data)) {
        errors.push({ file: "town-rules.json", ...err });
    }
    return errors;
}

/** Throw DataValidationError if raw town-rules.json data is invalid. */
export function assertValidTownRulesData(data) {
    const errors = validateTownRulesData(data);
    if (errors.length > 0) throw new DataValidationError(errors);
    return data;
}

function assertSize(size, rules) {
    const spec = rules?.sizes?.[size];
    if (!spec) {
        throw new Error(`Unknown town size "${size}" (expected one of: ${TOWN_SIZES.join(", ")})`);
    }
    return spec;
}

function scaleInt(value, percent) {
    return Math.round((value * percent) / 100);
}

function normalizeRole(rawRole) {
    const key = String(rawRole || "").trim().toLowerCase();
    return ROLE_ALIASES[key] || key;
}

function resolveCategory(building, normalizedRole) {
    if (building.category && TOWN_CATEGORIES.includes(building.category)) return building.category;
    return ROLE_TO_CATEGORY[normalizedRole] || "workFarmsAndStores";
}

function dist(ax, ay, bx, by) {
    return Math.hypot(ax - bx, ay - by);
}

function centerOf(entry) {
    const w = Number.isFinite(entry.width) ? entry.width : 1;
    const h = Number.isFinite(entry.height) ? entry.height : 1;
    return { x: entry.x + w / 2, y: entry.y + h / 2 };
}

/**
 * Apportion `buildingCount` buildings across the five town categories using
 * largest-remainder (Hamilton) integer rounding so the counts always sum to
 * exact `buildingCount`.
 */
export function allocateBuildingsByCategory(size, buildingCount, rules, { coastal = false } = {}) {
    const spec = assertSize(size, rules);
    const total = Math.max(0, Math.round(buildingCount));
    const shares = spec.categorySharesPercent;

    const exact = TOWN_CATEGORIES.map((category, index) => {
        const raw = (total * (shares[category] || 0)) / 100;
        const base = Math.floor(raw);
        return { category, index, base, remainder: raw - base };
    });

    const allocated = {};
    let used = 0;
    for (const item of exact) {
        allocated[item.category] = item.base;
        used += item.base;
    }

    let remaining = total - used;
    const byRemainder = [...exact].sort((a, b) => (b.remainder - a.remainder) || (a.index - b.index));
    for (let i = 0; remaining > 0; i++) {
        const pick = byRemainder[i % byRemainder.length];
        allocated[pick.category] += 1;
        remaining -= 1;
    }

    // Enforce hard civic floors while keeping total strictly exact.
    const minHomes = size === "major-city" ? Math.ceil((total * 45) / 100) : Math.ceil(total / 2);
    const floors = {
        homes: Math.min(total, Math.max(spec.requiredCounts.homes.min > total ? total : 0, minHomes)),
        publicAndFaith: Math.min(total, 1)
    };
    const transferOrder = ["workFarmsAndStores", "shopsAndInns", "daysOut", "publicAndFaith", "homes"];

    for (const [category, floor] of Object.entries(floors)) {
        while (allocated[category] < floor) {
            const donor = transferOrder.find((cand) => cand !== category && allocated[cand] > (floors[cand] || 0));
            if (!donor) break;
            allocated[donor] -= 1;
            allocated[category] += 1;
        }
    }

    const waterfrontReserved = coastal
        ? Math.min(allocated.workFarmsAndStores, rules.coastalModifier?.minWaterfrontBuildingsBySize?.[size] || 0)
        : 0;

    return {
        ...allocated,
        waterfrontReserved
    };
}

/**
 * Compute deterministic building, population, vehicle, animal, and fire-brigade
 * targets for a town under the specified climate, era, time, weather, condition,
 * and graphics quality settings.
 */
export function computeTownTargets(options, rules) {
    const {
        size,
        climate = "temperate",
        era = "1950",
        coastal = false,
        hourPhase = "noon",
        weather = "sunny",
        condition = "normal",
        graphicsQuality = "high"
    } = options || {};

    const spec = assertSize(size, rules);
    const climateSpec = rules.climates[climate];
    if (!climateSpec) {
        throw new Error(`Unknown climate "${climate}" (expected one of: ${TOWN_CLIMATES.join(", ")})`);
    }
    const eraSpec = rules.eras[String(era)];
    if (!eraSpec) {
        throw new Error(`Unknown era "${era}" (expected one of: ${TOWN_ERAS.join(", ")})`);
    }
    const conditionSpec = rules.conditions[condition];
    if (!conditionSpec) {
        throw new Error(`Unknown condition "${condition}" (expected one of: ${TOWN_CONDITIONS.join(", ")})`);
    }
    const hourPercent = rules.hourlyOutdoorPercent[hourPhase];
    if (hourPercent === undefined) {
        throw new Error(`Unknown hourPhase "${hourPhase}"`);
    }
    const weatherPercent = rules.weatherOutdoorPercent[weather];
    if (weatherPercent === undefined) {
        throw new Error(`Unknown weather "${weather}"`);
    }
    const qualityPercent = rules.frameBudget.qualityScalePercent[graphicsQuality];
    if (qualityPercent === undefined) {
        throw new Error(`Unknown graphicsQuality "${graphicsQuality}"`);
    }

    const buildingCount = options.buildingCount === undefined
        ? spec.buildings.typical
        : Math.max(1, Math.round(options.buildingCount));

    const { waterfrontReserved, ...buildingsByCategory } = allocateBuildingsByCategory(
        size,
        buildingCount,
        rules,
        { coastal }
    );

    // Story population scales with homes, climate household size, and era.
    const residentsPerHome = (spec.population.storyResidentsPerHome
        * climateSpec.householdMultiplierPercent
        * eraSpec.householdMultiplierPercent) / 10000;
    const storyResidents = condition === "abandoned"
        ? 0
        : Math.round(buildingsByCategory.homes * residentsPerHome);

    // Outdoor people curve: base noon target -> hour -> climate phase -> weather -> condition.
    let phaseClimatePercent = 100;
    if (hourPhase === "noon" || hourPhase === "afternoon") {
        phaseClimatePercent = climateSpec.middayOutdoorMultiplierPercent;
    } else if (hourPhase === "evening") {
        phaseClimatePercent = climateSpec.eveningOutdoorMultiplierPercent;
    }
    const nightDropFactor = NIGHT_PHASES.has(hourPhase)
        ? 100 - (conditionSpec.nightExtraDropPercent || 0)
        : 100;

    const rawOutdoor = (((((spec.population.noonOutdoorTarget * hourPercent) / 100)
        * phaseClimatePercent) / 100)
        * weatherPercent / 100)
        * conditionSpec.outdoorPeoplePercent / 100
        * nightDropFactor / 100;
    const outdoorPeopleStory = condition === "abandoned" || conditionSpec.outdoorPeoplePercent === 0
        ? 0
        : Math.max(0, Math.round(rawOutdoor));

    const peopleCap = Math.max(
        0,
        Math.floor((Math.min(spec.population.maxDrawnPeople, rules.frameBudget.maxDrawnPeopleGlobal) * qualityPercent) / 100)
    );
    const drawnPeople = Math.min(outdoorPeopleStory, peopleCap);

    // Vehicles scaled by climate and era, then condition.
    const baseCars = (buildingsByCategory.homes * spec.vehicles1950.carsPer10Homes) / 10;
    const scaledCars = Math.round(
        (baseCars * climateSpec.carsMultiplierPercent * eraSpec.carsMultiplierPercent) / 10000
    );
    const totalCars = condition === "abandoned"
        ? scaleInt(scaledCars, conditionSpec.parkedVehiclesPercent)
        : Math.max(0, scaledCars);
    const rawDrivingCars = Math.round(
        (totalCars * spec.vehicles1950.noonDrivingSharePercent * conditionSpec.drivingVehiclesPercent) / 10000
    );
    const drivingCars = Math.min(totalCars, Math.max(0, rawDrivingCars));
    const parkedCars = Math.max(0, totalCars - drivingCars);

    const bicycles = Math.max(
        0,
        condition === "abandoned"
            ? 0
            : Math.round(
                (spec.vehicles1950.bicycles
                    * climateSpec.bicyclesMultiplierPercent
                    * eraSpec.bicyclesMultiplierPercent
                    * weatherPercent
                    * conditionSpec.outdoorPeoplePercent) / 100000000
            )
    );
    const cartsAndTractors = Math.max(
        0,
        condition === "abandoned"
            ? 0
            : Math.round(
                (spec.vehicles1950.cartsAndTractors
                    * climateSpec.cartsAndPackAnimalsMultiplierPercent
                    * eraSpec.cartsMultiplierPercent) / 10000
            )
    );
    const buses = Math.max(
        0,
        condition === "abandoned"
            ? 0
            : Math.round((spec.vehicles1950.buses * eraSpec.busesMultiplierPercent) / 100)
    );

    const totalVehiclesStory = totalCars + bicycles + cartsAndTractors + buses;
    const vehicleCap = Math.max(
        0,
        Math.floor((Math.min(spec.vehicles1950.maxDrawnVehicles, rules.frameBudget.maxDrawnVehiclesGlobal) * qualityPercent) / 100)
    );
    const drawnVehicles = Math.min(totalVehiclesStory, vehicleCap);

    // Animals scaled by climate, coastal bonus, weather, and town condition.
    const animalCondWeather = (weatherPercent * conditionSpec.animalsOutdoorPercent) / 10000;
    const dogsAndCats = Math.max(0, Math.round(spec.animals1950.dogsAndCats * animalCondWeather));
    const pigeonsAndBirds = Math.max(0, Math.round(spec.animals1950.pigeonsAndBirds * animalCondWeather));
    const chickensAndDucks = Math.max(0, Math.round(spec.animals1950.chickensAndDucks * animalCondWeather));
    const goatsAndDonkeys = Math.max(
        0,
        Math.round((spec.animals1950.goatsAndDonkeys * climateSpec.cartsAndPackAnimalsMultiplierPercent * animalCondWeather) / 100)
    );
    const harbourBirdsAndCats = coastal
        ? Math.max(0, Math.round((rules.coastalModifier.gullsAndHarbourCatsBonus || 0) * animalCondWeather))
        : 0;
    const totalAnimalsStory = dogsAndCats + pigeonsAndBirds + chickensAndDucks + goatsAndDonkeys + harbourBirdsAndCats;
    const animalCap = Math.max(
        0,
        Math.floor((Math.min(spec.animals1950.maxDrawnAnimals, rules.frameBudget.maxDrawnAnimalsGlobal) * qualityPercent) / 100)
    );
    const drawnAnimals = Math.min(totalAnimalsStory, animalCap);

    return {
        size,
        climate,
        era: String(era),
        coastal,
        hourPhase,
        weather,
        condition,
        graphicsQuality,
        buildingCount,
        buildingsByCategory,
        waterfrontTarget: waterfrontReserved,
        fireBrigade: { ...spec.fireBrigade },
        storyResidents,
        outdoorPeopleStory,
        drawnPeople,
        peopleCap,
        vehicles: {
            totalCars,
            parkedCars,
            drivingCars,
            bicycles,
            cartsAndTractors,
            buses,
            totalVehiclesStory,
            drawnVehicles,
            vehicleCap
        },
        animals: {
            dogsAndCats,
            pigeonsAndBirds,
            chickensAndDucks,
            goatsAndDonkeys,
            harbourBirdsAndCats,
            totalAnimalsStory,
            drawnAnimals,
            animalCap
        },
        flags: {
            queueAtFoodAndHall: conditionSpec.queueAtFoodAndHall,
            streetLampsLit: conditionSpec.streetLampsLit,
            openShopsPercent: conditionSpec.openShopsPercent
        }
    };
}

function summarizeBuildings(town) {
    const categoryCounts = {
        homes: 0,
        shopsAndInns: 0,
        workFarmsAndStores: 0,
        publicAndFaith: 0,
        daysOut: 0
    };
    const roleCounts = {};
    const specificRoleCounts = {};
    const waterfrontCountRef = { value: 0 };
    const normalizedBuildings = [];

    if (Array.isArray(town.buildings)) {
        for (let i = 0; i < town.buildings.length; i++) {
            const raw = town.buildings[i] || {};
            const specificRole = String(raw.specificRole || raw.role || raw.type || "building").trim().toLowerCase();
            const role = normalizeRole(raw.role || raw.type || specificRole);
            const category = resolveCategory(raw, role);
            const entry = {
                ...raw,
                id: raw.id || `${role}-${i + 1}`,
                role,
                specificRole,
                category
            };
            normalizedBuildings.push(entry);
            categoryCounts[category] = (categoryCounts[category] || 0) + 1;
            roleCounts[role] = (roleCounts[role] || 0) + 1;
            specificRoleCounts[specificRole] = (specificRoleCounts[specificRole] || 0) + 1;
            if (raw.zone === "waterfront" || WATERFRONT_ROLES.has(role) || WATERFRONT_ROLES.has(specificRole)) {
                waterfrontCountRef.value += 1;
            }
        }
    } else if (town.counts && typeof town.counts === "object") {
        for (const cat of TOWN_CATEGORIES) {
            categoryCounts[cat] = Math.max(0, Math.round(town.counts[cat] || 0));
        }
        if (town.roleCounts && typeof town.roleCounts === "object") {
            for (const [k, v] of Object.entries(town.roleCounts)) {
                const count = Math.max(0, Math.round(v || 0));
                const specKey = k.trim().toLowerCase();
                const norm = normalizeRole(specKey);
                roleCounts[norm] = (roleCounts[norm] || 0) + count;
                specificRoleCounts[specKey] = (specificRoleCounts[specKey] || 0) + count;
                if (WATERFRONT_ROLES.has(norm) || WATERFRONT_ROLES.has(specKey)) {
                    waterfrontCountRef.value += count;
                }
            }
        }
        if (roleCounts.home === undefined && categoryCounts.homes > 0) {
            roleCounts.home = categoryCounts.homes;
        }
    }

    const totalBuildings = TOWN_CATEGORIES.reduce((sum, cat) => sum + (categoryCounts[cat] || 0), 0);
    return {
        categoryCounts,
        roleCounts,
        specificRoleCounts,
        waterfrontCount: town.waterfrontCount ?? waterfrontCountRef.value,
        totalBuildings,
        normalizedBuildings
    };
}

function getTownCenter(town, buildings) {
    if (town.squarePos && Number.isFinite(town.squarePos.x) && Number.isFinite(town.squarePos.y)) {
        return { x: town.squarePos.x, y: town.squarePos.y };
    }
    const positioned = buildings.filter((b) => Number.isFinite(b.x) && Number.isFinite(b.y));
    if (positioned.length === 0) return null;
    const sum = positioned.reduce((acc, b) => {
        const c = centerOf(b);
        return { x: acc.x + c.x, y: acc.y + c.y };
    }, { x: 0, y: 0 });
    return { x: sum.x / positioned.length, y: sum.y / positioned.length };
}

function matchesRuleRole(building, ruleRole) {
    if (ruleRole === "dirty-work") {
        return DIRTY_WORK_SET.has(building.role) || DIRTY_WORK_SET.has(building.specificRole) || building.zone === "downwind";
    }
    return building.role === ruleRole || building.specificRole === ruleRole;
}

/**
 * Inspect a town layout and report what is missing, what is excessive, and any
 * street-width or placement/downwind violations.
 */
export function checkTown(town, rules) {
    const spec = assertSize(town?.size, rules);
    const missing = [];
    const tooMuch = [];
    const placementViolations = [];

    const {
        categoryCounts,
        roleCounts,
        specificRoleCounts,
        waterfrontCount,
        totalBuildings,
        normalizedBuildings
    } = summarizeBuildings(town);

    const req = spec.requiredCounts;

    // Total building count range.
    if (totalBuildings < spec.buildings.min) {
        missing.push({
            code: "too-few-buildings",
            roleOrCategory: "buildings",
            expectedMin: spec.buildings.min,
            actual: totalBuildings,
            message: `${town.size} has ${totalBuildings} buildings, needs at least ${spec.buildings.min}`
        });
    } else if (totalBuildings > spec.buildings.max) {
        tooMuch.push({
            code: "too-many-buildings",
            roleOrCategory: "buildings",
            expectedMax: spec.buildings.max,
            actual: totalBuildings,
            message: `${town.size} has ${totalBuildings} buildings, max is ${spec.buildings.max}`
        });
    }

    // Homes check (always flags zero homes or below required minimum / share).
    const homesCount = categoryCounts.homes;
    if (homesCount === 0 || homesCount < req.homes.min) {
        missing.push({
            code: "missing-homes",
            roleOrCategory: "homes",
            expectedMin: req.homes.min,
            actual: homesCount,
            message: homesCount === 0
                ? `${town.size} has no homes (needs at least ${req.homes.min})`
                : `${town.size} has only ${homesCount} homes (needs at least ${req.homes.min})`
        });
    } else if (town.size !== "major-city" && totalBuildings > 0 && homesCount * 2 < totalBuildings) {
        missing.push({
            code: "missing-homes",
            roleOrCategory: "homes",
            expectedMin: Math.ceil(totalBuildings / 2),
            actual: homesCount,
            message: `${town.size} homes make up less than half of buildings (${homesCount}/${totalBuildings})`
        });
    }
    if (homesCount > req.homes.max) {
        tooMuch.push({
            code: "excess-homes",
            roleOrCategory: "homes",
            expectedMax: req.homes.max,
            actual: homesCount,
            message: `${town.size} has ${homesCount} homes, max is ${req.homes.max}`
        });
    }

    // Civic and category counts.
    const civicChecks = [
        { key: "townHall", actual: roleCounts["town-hall"] || 0, missingCode: "missing-town-hall", excessCode: "excess-town-hall", label: "town hall" },
        { key: "faith", actual: roleCounts.faith || 0, missingCode: "missing-faith", excessCode: "excess-faith", label: "faith buildings" },
        { key: "waterSupply", actual: roleCounts["water-supply"] || 0, missingCode: "missing-water-supply", excessCode: "excess-water-supply", label: "water supply" },
        { key: "school", actual: roleCounts.school || 0, missingCode: "missing-school", excessCode: "excess-school", label: "schools" },
        { key: "shopsAndInns", actual: categoryCounts.shopsAndInns, missingCode: "missing-shops", excessCode: "excess-shops", label: "shops and inns" },
        { key: "workFarmsAndStores", actual: categoryCounts.workFarmsAndStores, missingCode: "missing-work", excessCode: "excess-work", label: "work, farms and stores" },
        { key: "daysOut", actual: categoryCounts.daysOut, missingCode: "missing-days-out", excessCode: "excess-days-out", label: "days out places" }
    ];

    for (const check of civicChecks) {
        const range = req[check.key];
        if (!range) continue;
        if (check.actual < range.min) {
            missing.push({
                code: check.missingCode,
                roleOrCategory: check.key,
                expectedMin: range.min,
                actual: check.actual,
                message: `${town.size} has ${check.actual} ${check.label}, needs at least ${range.min}`
            });
        }
        if (check.actual > range.max) {
            tooMuch.push({
                code: check.excessCode,
                roleOrCategory: check.key,
                expectedMax: range.max,
                actual: check.actual,
                message: `${town.size} has ${check.actual} ${check.label}, max is ${range.max}`
            });
        }
    }

    // Fire brigade check (if caller specifies buildings list with civic entries or explicit fireStations count).
    const fireStations = town.fireStations !== undefined
        ? town.fireStations
        : (roleCounts["fire-station"] || 0);
    if (spec.fireBrigade.stations > 0 && fireStations < spec.fireBrigade.stations) {
        missing.push({
            code: "missing-fire-station",
            roleOrCategory: "fire-station",
            expectedMin: spec.fireBrigade.stations,
            actual: fireStations,
            message: `${town.size} has ${fireStations} fire station(s), needs ${spec.fireBrigade.stations}`
        });
    }

    // Coastal waterfront requirement.
    if (town.coastal) {
        const minWaterfront = rules.coastalModifier?.minWaterfrontBuildingsBySize?.[town.size] || 0;
        if (waterfrontCount < minWaterfront) {
            missing.push({
                code: "missing-waterfront",
                roleOrCategory: "waterfront",
                expectedMin: minWaterfront,
                actual: waterfrontCount,
                message: `coastal ${town.size} has ${waterfrontCount} waterfront building(s), needs at least ${minWaterfront}`
            });
        }
    }

    // Unique large landmarks ("never two of the same large place", CV18).
    for (const uniqueRole of rules.placementRules?.uniqueLargeRoles || []) {
        const normUnique = uniqueRole.toLowerCase();
        const count = specificRoleCounts[normUnique] || 0;
        if (count > 1) {
            tooMuch.push({
                code: "duplicate-landmark",
                roleOrCategory: normUnique,
                expectedMax: 1,
                actual: count,
                message: `${town.size} has ${count} ${normUnique} landmarks, max is 1`
            });
        }
    }

    // Street width checks.
    if (town.streets && typeof town.streets === "object") {
        const minMain = rules.streets.mainRoadWidthTiles;
        const minSide = rules.streets.sideStreetWidthTiles;
        if (Number.isFinite(town.streets.mainRoadWidthTiles) && town.streets.mainRoadWidthTiles < minMain) {
            placementViolations.push({
                code: "narrow-main-road",
                buildingId: null,
                role: "main-road",
                message: `main road is ${town.streets.mainRoadWidthTiles} tile(s) wide, must be at least ${minMain}`
            });
        }
        if (Number.isFinite(town.streets.sideStreetWidthTiles) && town.streets.sideStreetWidthTiles < minSide) {
            placementViolations.push({
                code: "narrow-side-street",
                buildingId: null,
                role: "side-street",
                message: `side street is ${town.streets.sideStreetWidthTiles} tile(s) wide, must be at least ${minSide}`
            });
        }
    }

    // Spatial placement checks (only evaluated when coordinates/flags are provided).
    const positioned = normalizedBuildings.filter((b) => Number.isFinite(b.x) && Number.isFinite(b.y));
    const townCenter = getTownCenter(town, positioned);

    if (positioned.length > 0 || normalizedBuildings.some((b) => b.onMainRoad !== undefined || b.distanceToEdge !== undefined)) {
        for (const rule of rules.placementRules?.mustBeNear || []) {
            if (rule.target === "square" && town.squarePos) {
                const candidates = positioned.filter((b) => matchesRuleRole(b, rule.role));
                if (rule.role === "faith" && (town.size === "big-town" || town.size === "major-city")) {
                    // At least one main faith building must sit by the square; neighbourhood chapels may serve outer quarters.
                    const anyNear = candidates.some((b) => {
                        const c = centerOf(b);
                        return dist(c.x, c.y, town.squarePos.x, town.squarePos.y) <= rule.maxDistanceTiles;
                    });
                    if (candidates.length > 0 && !anyNear) {
                        placementViolations.push({
                            code: "too-far-from-square",
                            buildingId: candidates[0].id,
                            role: rule.role,
                            message: `no ${rule.role} building is within ${rule.maxDistanceTiles} tiles of the square`
                        });
                    }
                    continue;
                }
                for (const b of candidates) {
                    if (rule.role === "water-supply" && b.zone === "edge") continue;
                    const c = centerOf(b);
                    const d = dist(c.x, c.y, town.squarePos.x, town.squarePos.y);
                    if (d > rule.maxDistanceTiles) {
                        placementViolations.push({
                            code: "too-far-from-square",
                            buildingId: b.id,
                            role: b.role,
                            message: `${b.id} (${b.role}) is ${d.toFixed(1)} tiles from square (max ${rule.maxDistanceTiles})`
                        });
                    }
                }
            } else if (rule.target === "home") {
                const homes = positioned.filter((b) => b.role === "home");
                if (homes.length > 0) {
                    for (const b of positioned.filter((cand) => matchesRuleRole(cand, rule.role))) {
                        const c = centerOf(b);
                        const nearest = Math.min(...homes.map((h) => {
                            const hc = centerOf(h);
                            return dist(c.x, c.y, hc.x, hc.y);
                        }));
                        if (nearest > rule.maxDistanceTiles) {
                            placementViolations.push({
                                code: "too-far-from-homes",
                                buildingId: b.id,
                                role: b.role,
                                message: `${b.id} (${b.role}) is ${nearest.toFixed(1)} tiles from nearest home (max ${rule.maxDistanceTiles})`
                            });
                        }
                    }
                }
            } else if (rule.target === "main-road") {
                for (const b of normalizedBuildings.filter((cand) => matchesRuleRole(cand, rule.role))) {
                    if (b.onMainRoad === false || (Number.isFinite(b.distanceToMainRoad) && b.distanceToMainRoad > rule.maxDistanceTiles)) {
                        placementViolations.push({
                            code: "fire-station-off-main-road",
                            buildingId: b.id,
                            role: b.role,
                            message: `${b.id} must be within ${rule.maxDistanceTiles} tiles of a main road`
                        });
                    }
                }
            } else if (rule.target === "railway-or-edge") {
                for (const b of normalizedBuildings.filter((cand) => matchesRuleRole(cand, rule.role))) {
                    if (b.distanceToRailway !== undefined || b.distanceToEdge !== undefined) {
                        const nearest = Math.min(
                            Number.isFinite(b.distanceToRailway) ? b.distanceToRailway : Infinity,
                            Number.isFinite(b.distanceToEdge) ? b.distanceToEdge : Infinity
                        );
                        if (nearest > rule.maxDistanceTiles) {
                            placementViolations.push({
                                code: "dirty-work-not-at-edge",
                                buildingId: b.id,
                                role: b.role,
                                message: `${b.id} is ${nearest.toFixed(1)} tiles from railway/edge (max ${rule.maxDistanceTiles})`
                            });
                        }
                    }
                }
            }
        }

        for (const rule of rules.placementRules?.mustNotBeNear || []) {
            const sources = positioned.filter((b) => matchesRuleRole(b, rule.role));
            for (const src of sources) {
                const sc = centerOf(src);
                if (rule.forbidden === "square" && town.squarePos) {
                    const d = dist(sc.x, sc.y, town.squarePos.x, town.squarePos.y);
                    if (d < rule.minDistanceTiles) {
                        placementViolations.push({
                            code: "too-close-to-square",
                            buildingId: src.id,
                            role: src.role,
                            message: `${src.id} (${src.role}) is ${d.toFixed(1)} tiles from square (min ${rule.minDistanceTiles})`
                        });
                    }
                    continue;
                }
                const forbiddenTargets = positioned.filter((b) => b.id !== src.id && matchesRuleRole(b, rule.forbidden));
                for (const target of forbiddenTargets) {
                    const tc = centerOf(target);
                    const d = dist(sc.x, sc.y, tc.x, tc.y);
                    if (d < rule.minDistanceTiles) {
                        placementViolations.push({
                            code: "too-close-to-forbidden",
                            buildingId: src.id,
                            role: src.role,
                            message: `${src.id} (${src.role}) is ${d.toFixed(1)} tiles from ${target.id} (${rule.forbidden}), min is ${rule.minDistanceTiles}`
                        });
                    }
                }
            }
        }

        if (rules.placementRules?.requireDirtyWorkDownwind && town.windDirection && townCenter) {
            const { dx, dy } = town.windDirection;
            if (Number.isFinite(dx) && Number.isFinite(dy) && (dx !== 0 || dy !== 0)) {
                for (const b of positioned.filter((cand) => matchesRuleRole(cand, "dirty-work"))) {
                    const c = centerOf(b);
                    const dot = (c.x - townCenter.x) * dx + (c.y - townCenter.y) * dy;
                    if (dot < 0) {
                        placementViolations.push({
                            code: "upwind-dirty-work",
                            buildingId: b.id,
                            role: b.role,
                            message: `${b.id} (${b.role}) sits upwind of town centre`
                        });
                    }
                }
            }
        }
        if (Array.isArray(town.oldQuarters)) {
            for (const q of town.oldQuarters) {
                const res = checkOldQuarter(q);
                for (const issue of res.issues) {
                    placementViolations.push({
                        code: issue.code,
                        buildingId: q.id || "old-quarter",
                        role: "old-quarter",
                        message: issue.message
                    });
                }
            }
        }
    }

    const ok = missing.length === 0 && tooMuch.length === 0 && placementViolations.length === 0;
    const summaryParts = [];
    if (missing.length > 0) summaryParts.push(`${missing.length} missing`);
    if (tooMuch.length > 0) summaryParts.push(`${tooMuch.length} too much`);
    if (placementViolations.length > 0) summaryParts.push(`${placementViolations.length} placement`);
    const summary = ok
        ? `${town.size} (${totalBuildings} buildings) passes all town rules`
        : `${town.size} (${totalBuildings} buildings) failed: ${summaryParts.join(", ")}`;

    return {
        ok,
        size: town.size,
        totalBuildings,
        categoryCounts,
        roleCounts,
        missing,
        tooMuch,
        placementViolations,
        summary
    };
}
