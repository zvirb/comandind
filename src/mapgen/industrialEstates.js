/**
 * TW30 — Industrial estates: units, yards and docks on a road of their own.
 *
 * Pure deterministic ESM module (zero bare `.json` imports, zero DOM/PIXI deps).
 */

export const ESTATE_RULES = Object.freeze({
    "big-town": { count: 1, minUnits: 6, maxUnits: 10 },
    "major-city": { count: 2, minUnits: 12, maxUnits: 20 },
    loopRoadWidthTiles: 3,
    minDistanceFromHomesTiles: 8,
    maxGarageSimultaneousRepairs: 2,
    yardLorrySlots: 2
});

const LARGE_WORKS = Object.freeze(["factory-cv16", "steelworks-cv22", "refinery-cv25"]);

function createRng(seed) {
    let s = (Number(seed) || 1) >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Generate a downwind industrial estate for a big town or major city.
 */
export function buildIndustrialEstate(options = {}) {
    const size = options.size === "major-city" ? "major-city" : "big-town";
    const rule = ESTATE_RULES[size];
    const seed = Number.isFinite(options.seed) ? options.seed : 1;
    const rng = createRng(seed);
    const wind = options.windDirection || { dx: 1, dy: 0 };
    const townCenter = options.townCenter || { x: 20, y: 20 };
    const homes = Array.isArray(options.homes) ? options.homes : [townCenter];

    // Push origin downwind so it sits >= 8 tiles from every home
    const norm = Math.hypot(wind.dx || 1, wind.dy || 0) || 1;
    const wx = (wind.dx || 1) / norm;
    const wy = (wind.dy || 0) / norm;
    let ox = Math.round(townCenter.x + wx * 12);
    let oy = Math.round(townCenter.y + wy * 12);
    const minHomeDist = () => Math.min(...homes.map((h) => Math.hypot(ox - h.x, oy - h.y)));
    let guard = 0;
    while (minHomeDist() < ESTATE_RULES.minDistanceFromHomesTiles && guard < 20) {
        ox += Math.round(wx * 2) || 2;
        oy += Math.round(wy * 2);
        guard += 1;
    }

    const requested = Number.isFinite(options.unitCount)
        ? options.unitCount
        : Math.floor(rule.minUnits + rng() * (rule.maxUnits - rule.minUnits + 1));
    const unitCount = Math.max(rule.minUnits, Math.min(rule.maxUnits, requested));

    const cols = Math.ceil(unitCount / 2);
    const units = [];
    for (let i = 0; i < unitCount; i += 1) {
        const row = i < cols ? 0 : 1;
        const col = i < cols ? i : i - cols;
        const ux = ox + col * 4;
        const uy = oy + row * 6;
        const isNightLit = i < Math.min(3, Math.max(2, Math.floor(unitCount / 4)));
        const isStorehouse = i % 3 === 0;
        units.push({
            id: `estate-${seed}-unit-${i + 1}`,
            kind: isStorehouse ? "storehouse" : i % 3 === 1 ? "workshop" : "lorry-garage",
            x: ux,
            y: uy,
            officeFacing: "road",
            dockFacing: "yard",
            yard: {
                x: ux,
                y: uy + (row === 0 ? -1 : 1),
                lorrySlots: ESTATE_RULES.yardLorrySlots,
                fenced: true,
                entrances: ["north", "south"], // Two ways into every yard
                coverGoodsPallets: 2
            },
            longWallStopsShots: true,
            roofHoldsSoldiers: true,
            flammableBarrels: 2,
            railSidingServed: isStorehouse,
            nightLit: isNightLit,
            open: true
        });
    }

    const loopWidth = cols * 4 + 2;
    const loopRoad = {
        widthTiles: ESTATE_RULES.loopRoadWidthTiles, // Wide enough for builder & longest lorry
        bounds: { minX: ox - 1, minY: oy - 3, maxX: ox + loopWidth, maxY: oy + 9 },
        gates: [
            { id: "gate-west", x: ox - 1, y: oy + 3 },
            { id: "gate-east", x: ox + loopWidth, y: oy + 3 }
        ],
        builderCanLoopWithoutTurning: true,
        longestLorryCanLoopWithoutTurning: true
    };

    return {
        id: `estate-${seed}`,
        size,
        seed,
        origin: { x: ox, y: oy },
        distanceToNearestHome: Math.round(minHomeDist() * 10) / 10,
        downwind: true,
        largeWork: LARGE_WORKS[seed % LARGE_WORKS.length],
        railSiding: true,
        loopRoad,
        units,
        stockpileGoods: unitCount * 10,
        looted: false,
        ownerSide: null,
        garageActiveRepairs: 0,
        cutOffTicks: 0,
        events: []
    };
}

/**
 * Evaluate active shift activity by hour (morning siren + bikes, day lorries, 2-3 night-lit units).
 */
export function getEstateShiftState(estate, hour = 10) {
    const h = ((Number(hour) % 24) + 24) % 24;
    const openUnits = estate.units.filter((u) => u.open);
    const isMorningStart = h >= 6 && h < 8;
    const isDay = h >= 6 && h < 18;
    return {
        openCount: openUnits.length,
        sirenActive: isMorningStart && openUnits.length > 0,
        bicyclesArriving: isMorningStart ? openUnits.length * 3 : 0,
        lorriesActive: isDay ? openUnits.length : Math.min(1, openUnits.length),
        nightLightsOnUnits: isDay ? 0 : openUnits.filter((u) => u.nightLit).length
    };
}

/**
 * Step cut-off shutdown: when cut off from supply, units close one by one.
 */
export function stepIndustrialEstate(estate, { cutOff = false } = {}) {
    if (!cutOff) {
        estate.cutOffTicks = 0;
        return { closedThisStep: null };
    }
    estate.cutOffTicks += 1;
    const openUnit = estate.units.find((u) => u.open);
    if (!openUnit) return { closedThisStep: null };
    openUnit.open = false;
    estate.events.push({ type: "unit-closed-cutoff", unitId: openUnit.id });
    return { closedThisStep: openUnit.id };
}

/**
 * Request garage repairs (up to 2 vehicles at once) or storehouse purchase by town trust.
 */
export function requestEstateService(estate, { type = "repair", trust = 0, quantity = 5 } = {}) {
    if (trust < 10) {
        return { ok: false, reason: "Town trust too low for estate services" };
    }
    if (type === "repair") {
        if (estate.garageActiveRepairs >= ESTATE_RULES.maxGarageSimultaneousRepairs) {
            return { ok: false, reason: "Both garage bays are busy" };
        }
        estate.garageActiveRepairs += 1;
        return { ok: true, type: "repair", baysUsed: estate.garageActiveRepairs };
    }
    if (type === "buy") {
        const sold = Math.min(estate.stockpileGoods, Math.max(0, Number(quantity) || 0));
        estate.stockpileGoods -= sold;
        return { ok: true, type: "buy", quantity: sold, priceMultiplier: 1.0 };
    }
    return { ok: false, reason: `Unknown estate service: ${type}` };
}

/**
 * Taking the estate by force yields stockpiled goods once and costs town trust.
 */
export function captureEstateByForce(estate, sideId) {
    const loot = estate.looted ? 0 : estate.stockpileGoods;
    estate.looted = true;
    estate.stockpileGoods = 0;
    estate.ownerSide = sideId;
    const trustPenalty = loot > 0 ? 15 : 5;
    estate.events.push({ type: "estate-captured-force", sideId, loot, trustPenalty });
    return { sideId, loot, trustPenalty };
}

export function serializeIndustrialEstate(estate) {
    return JSON.stringify(estate);
}

export function deserializeIndustrialEstate(raw) {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return {
        ...parsed,
        origin: { ...parsed.origin },
        loopRoad: {
            ...parsed.loopRoad,
            bounds: { ...parsed.loopRoad.bounds },
            gates: (parsed.loopRoad.gates || []).map((g) => ({ ...g }))
        },
        units: (parsed.units || []).map((u) => ({
            ...u,
            yard: { ...u.yard, entrances: [...u.yard.entrances] }
        })),
        events: (parsed.events || []).map((e) => ({ ...e }))
    };
}
