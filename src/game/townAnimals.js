/**
 * TW12 — Pets, stray animals and village chickens.
 *
 * Pure deterministic ESM module (zero bare `.json` imports, zero DOM/PIXI deps).
 * All counts, caps and multipliers mirror `public/assets/data/town-rules.json`
 * (verified equal in Jest).
 */

import { findNearestDoor, isPassableGroundTile } from "./townWays.js";

export const TOWN_ANIMAL_RULES_MIRROR = {
    frameBudget: {
        maxDrawnAnimalsGlobal: 40,
        qualityScalePercent: {
            low: 50,
            medium: 75,
            high: 100
        }
    },
    sizes: {
        village: {
            animals1950: {
                dogsAndCats: 3,
                pigeonsAndBirds: 1,
                chickensAndDucks: 4,
                goatsAndDonkeys: 2,
                maxDrawnAnimals: 10
            }
        },
        "small-town": {
            animals1950: {
                dogsAndCats: 4,
                pigeonsAndBirds: 2,
                chickensAndDucks: 2,
                goatsAndDonkeys: 1,
                maxDrawnAnimals: 10
            }
        },
        "big-town": {
            animals1950: {
                dogsAndCats: 6,
                pigeonsAndBirds: 5,
                chickensAndDucks: 1,
                goatsAndDonkeys: 0,
                maxDrawnAnimals: 14
            }
        },
        "major-city": {
            animals1950: {
                dogsAndCats: 9,
                pigeonsAndBirds: 10,
                chickensAndDucks: 0,
                goatsAndDonkeys: 0,
                maxDrawnAnimals: 22
            }
        }
    },
    climates: {
        temperate: { cartsAndPackAnimalsMultiplierPercent: 100 },
        desert: { cartsAndPackAnimalsMultiplierPercent: 150 },
        winter: { cartsAndPackAnimalsMultiplierPercent: 110 }
    },
    weatherOutdoorPercent: {
        sunny: 100,
        cloudy: 90,
        rain: 35,
        snow: 45,
        heatwave: 55,
        storm: 10
    },
    conditions: {
        normal: { animalsOutdoorPercent: 100 },
        hungry: { animalsOutdoorPercent: 60 },
        dark: { animalsOutdoorPercent: 90 },
        "shot-at": { animalsOutdoorPercent: 15 },
        abandoned: { animalsOutdoorPercent: 35 }
    }
};

export const ANIMAL_SPECIES = Object.freeze({
    "dog-lead": {
        id: "dog-lead",
        label: "Dog on a lead",
        group: "dogsAndCats",
        preferredZones: ["main-street", "square", "residential"],
        detectRangeTiles: 7,
        speedTilesPerSec: 1.4,
        breedRatePerHour: 0,
        fleeBehavior: "flee-with-people",
        nightAlert: true,
        flushOnNoise: false
    },
    "stray-dog": {
        id: "stray-dog",
        label: "Stray dog",
        group: "dogsAndCats",
        preferredZones: ["square", "main-street", "edge"],
        detectRangeTiles: 10,
        speedTilesPerSec: 1.6,
        breedRatePerHour: 0.02,
        fleeBehavior: "flee-with-people",
        nightAlert: true,
        flushOnNoise: false,
        canJoinSquad: true,
        squadMoodBonus: 3,
        moodRef: "EM05"
    },
    cat: {
        id: "cat",
        label: "Roof cat",
        group: "dogsAndCats",
        preferredZones: ["residential", "square", "roof"],
        detectRangeTiles: 6,
        speedTilesPerSec: 1.8,
        breedRatePerHour: 0.02,
        fleeBehavior: "hide",
        nightAlert: false,
        flushOnNoise: false
    },
    pigeon: {
        id: "pigeon",
        label: "Square pigeon",
        group: "pigeonsAndBirds",
        preferredZones: ["square"],
        detectRangeTiles: 11,
        speedTilesPerSec: 3.6,
        breedRatePerHour: 0.03,
        fleeBehavior: "fly-up",
        nightAlert: false,
        flushOnNoise: true
    },
    "caged-bird": {
        id: "caged-bird",
        label: "Caged bird",
        group: "pigeonsAndBirds",
        preferredZones: ["window"],
        detectRangeTiles: 6,
        speedTilesPerSec: 0,
        breedRatePerHour: 0,
        fleeBehavior: "stay-caged",
        nightAlert: false,
        flushOnNoise: false
    },
    chicken: {
        id: "chicken",
        label: "Village chicken",
        group: "chickensAndDucks",
        preferredZones: ["edge", "residential"],
        detectRangeTiles: 5,
        speedTilesPerSec: 2.8,
        breedRatePerHour: 0.04,
        fleeBehavior: "scatter",
        nightAlert: false,
        flushOnNoise: false,
        invulnerableToVehicles: true,
        clucksOnScatter: true
    },
    duck: {
        id: "duck",
        label: "Village duck",
        group: "chickensAndDucks",
        preferredZones: ["edge", "waterfront"],
        detectRangeTiles: 5,
        speedTilesPerSec: 2.2,
        breedRatePerHour: 0.03,
        fleeBehavior: "scatter",
        nightAlert: false,
        flushOnNoise: false,
        invulnerableToVehicles: true
    },
    goat: {
        id: "goat",
        label: "Town goat",
        group: "goatsAndDonkeys",
        preferredZones: ["edge", "residential"],
        detectRangeTiles: 6,
        speedTilesPerSec: 1.3,
        breedRatePerHour: 0.01,
        fleeBehavior: "scatter",
        nightAlert: false,
        flushOnNoise: false
    },
    donkey: {
        id: "donkey",
        label: "Village donkey",
        group: "goatsAndDonkeys",
        preferredZones: ["edge", "main-street"],
        detectRangeTiles: 7,
        speedTilesPerSec: 1.1,
        breedRatePerHour: 0.005,
        fleeBehavior: "stand-braying",
        nightAlert: false,
        flushOnNoise: false
    }
});

export const HUMAN_NIGHT_DETECT_RANGE_TILES = 5;
export const STRAY_MOOD_BONUS_EM05 = 3;

function createRng(seed) {
    let s = (Number(seed) || 1) >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function getHourBand(hour) {
    const h = ((Number(hour) % 24) + 24) % 24;
    if (h < 5) return "midnight";
    if (h < 7) return "dawn";
    if (h < 11) return "morning";
    if (h < 14) return "noon";
    if (h < 18) return "afternoon";
    if (h < 22) return "evening";
    return "night";
}

/**
 * Compute target animal counts from TW01 rules mirror.
 */
export function computeTownAnimalTargets(options = {}, rules = TOWN_ANIMAL_RULES_MIRROR) {
    const size = options.size && rules.sizes[options.size] ? options.size : "small-town";
    const climate = options.climate && rules.climates[options.climate] ? options.climate : "temperate";
    const weather = options.weather && rules.weatherOutdoorPercent[options.weather] !== undefined ? options.weather : "sunny";
    const condition = options.condition && rules.conditions[options.condition] ? options.condition : "normal";
    const quality = options.quality && rules.frameBudget.qualityScalePercent[options.quality] !== undefined ? options.quality : "high";

    const spec = rules.sizes[size].animals1950;
    const climatePackPct = rules.climates[climate].cartsAndPackAnimalsMultiplierPercent;
    const condPct = rules.conditions[condition].animalsOutdoorPercent;
    const weatherPct = rules.weatherOutdoorPercent[weather];
    const outdoorFactor = (condPct / 100) * (weatherPct / 100);
    const qualityScale = rules.frameBudget.qualityScalePercent[quality];

    const dogsAndCats = Math.max(0, Math.round(spec.dogsAndCats * outdoorFactor));
    const pigeonsAndBirds = Math.max(0, Math.round(spec.pigeonsAndBirds * outdoorFactor));
    const chickensAndDucks = Math.max(0, Math.round(spec.chickensAndDucks * outdoorFactor));
    const goatsAndDonkeys = Math.max(0, Math.round((spec.goatsAndDonkeys * climatePackPct * outdoorFactor) / 100));

    const maxDrawn = Math.floor(
        (Math.min(spec.maxDrawnAnimals, rules.frameBudget.maxDrawnAnimalsGlobal) * qualityScale) / 100
    );

    return {
        size,
        climate,
        weather,
        condition,
        quality,
        dogsAndCats,
        pigeonsAndBirds,
        chickensAndDucks,
        goatsAndDonkeys,
        totalRaw: dogsAndCats + pigeonsAndBirds + chickensAndDucks + goatsAndDonkeys,
        maxDrawn,
        globalCap: Math.floor((rules.frameBudget.maxDrawnAnimalsGlobal * qualityScale) / 100)
    };
}

function makeAnimal(id, speciesId, townId, anchor, rng, index, { tileMap = null, town = null, allTowns = null } = {}) {
    const spec = ANIMAL_SPECIES[speciesId];
    const offsetAngle = rng() * Math.PI * 2;
    const radius = 0.5 + rng() * 3.5;
    let x = Math.round((anchor.x + Math.cos(offsetAngle) * radius) * 100) / 100;
    let y = Math.round((anchor.y + Math.sin(offsetAngle) * radius) * 100) / 100;
    const elevation = speciesId === "cat" && index % 2 === 0 ? "roof" : speciesId === "caged-bird" ? "window" : "ground";
    if (tileMap && elevation === "ground" && !isPassableGroundTile(tileMap, Math.floor(x), Math.floor(y), { kind: "animal" })) {
        const safe = findNearestDoor(tileMap, x, y, town, allTowns, { kind: "animal" });
        if (safe) {
            x = Math.round(safe.x * 100) / 100;
            y = Math.round(safe.y * 100) / 100;
        }
    }
    return {
        id,
        species: speciesId,
        townId,
        x,
        y,
        homeX: x,
        homeY: y,
        vx: 0,
        vy: 0,
        elevation,
        behavior: speciesId === "caged-bird" ? "perched" : "idle",
        alive: true,
        townOwned: true,
        autoFireTargetable: false,
        huntableByAccident: false,
        affectsFarms: false,
        invulnerableToVehicles: Boolean(spec.invulnerableToVehicles),
        breedRatePerHour: spec.breedRatePerHour,
        alertTimerSec: 0,
        barking: false,
        flying: false,
        clucking: false,
        hidden: false,
        attachedSquadId: null,
        moodDelta: 0,
        moodRef: null,
        ownerId: speciesId === "dog-lead" ? `${townId}-owner-${index}` : null,
        lastSoundCue: null,
        scatterCount: 0,
        barkCount: 0,
        flushCount: 0
    };
}

/**
 * Initialise town animals for a town without touching any farm herds.
 */
export function initTownAnimals(options = {}) {
    const seed = Number.isFinite(options.seed) ? options.seed : 101;
    const rng = createRng(seed);
    const townId = options.townId || "town-1";
    const center = options.center || { x: 20, y: 20 };
    const square = options.square || center;
    const edge = options.edge || { x: center.x + 6, y: center.y + 4 };
    const windowAnchor = options.windowAnchor || { x: center.x - 1, y: center.y - 1 };
    const snapCtx = { tileMap: options.tileMap || null, town: options.town || null, allTowns: options.allTowns || null };

    const targets = computeTownAnimalTargets(options);
    const animals = [];
    let seq = 0;

    const add = (speciesId, anchor) => {
        seq += 1;
        animals.push(makeAnimal(`${townId}-animal-${seq}`, speciesId, townId, anchor, rng, seq, snapCtx));
    };

    // Dogs (on lead + strays) and cats
    const dcPattern = ["stray-dog", "dog-lead", "cat"];
    for (let i = 0; i < targets.dogsAndCats; i += 1) {
        const sp = dcPattern[i % dcPattern.length];
        const anchor = sp === "cat" ? center : square;
        add(sp, anchor);
    }

    // Pigeons and caged birds
    for (let i = 0; i < targets.pigeonsAndBirds; i += 1) {
        const sp = i === targets.pigeonsAndBirds - 1 && targets.pigeonsAndBirds >= 2 ? "caged-bird" : "pigeon";
        add(sp, sp === "caged-bird" ? windowAnchor : square);
    }

    // Village chickens and ducks
    for (let i = 0; i < targets.chickensAndDucks; i += 1) {
        const sp = i % 3 === 2 ? "duck" : "chicken";
        add(sp, edge);
    }

    // Goats and donkeys
    for (let i = 0; i < targets.goatsAndDonkeys; i += 1) {
        const sp = i % 2 === 0 ? "goat" : "donkey";
        add(sp, edge);
    }

    return {
        townId,
        seed,
        rngState: Math.floor(rng() * 0xffffffff),
        hour: Number.isFinite(options.hour) ? options.hour : 12,
        weather: targets.weather,
        condition: targets.condition,
        quality: targets.quality,
        size: targets.size,
        climate: targets.climate,
        maxDrawn: targets.maxDrawn,
        globalCap: targets.globalCap,
        affectsFarms: false,
        townFleeing: false,
        animals,
        events: [],
        wokenGuardIds: [],
        squadMoodBoosts: {}
    };
}

function getDrawnAnimals(state) {
    const cap = Math.min(state.maxDrawn || 10, state.globalCap || 40);
    return state.animals.filter((a) => a.alive && !a.hidden).slice(0, cap);
}

/**
 * Return the list of animals eligible to be rendered this frame, enforcing TW01 caps.
 */
export function selectDrawableTownAnimals(state, globalBudgetOverride = null) {
    const baseCap = Math.min(state.maxDrawn || 10, state.globalCap || 40);
    const cap = Number.isFinite(globalBudgetOverride) ? Math.min(baseCap, Math.max(0, globalBudgetOverride)) : baseCap;
    return state.animals.filter((a) => a.alive && !a.hidden).slice(0, cap);
}

function dist(ax, ay, bx, by) {
    return Math.hypot(ax - bx, ay - by);
}

/**
 * Feed a stray dog so it stays with a squad and grants a small EM05 mood lift.
 */
export function feedStrayDog(state, animalId, squadId) {
    if (!state || !animalId || !squadId) {
        return { ok: false, reason: "Missing animalId or squadId" };
    }
    const animal = state.animals.find((a) => a.id === animalId);
    if (!animal) return { ok: false, reason: "Animal not found" };
    if (animal.species !== "stray-dog") return { ok: false, reason: "Only stray dogs can join a squad" };
    if (!animal.alive) return { ok: false, reason: "Animal is not alive" };

    animal.attachedSquadId = squadId;
    animal.behavior = "follow-squad";
    animal.moodDelta = STRAY_MOOD_BONUS_EM05;
    animal.moodRef = "EM05";
    state.squadMoodBoosts[squadId] = (state.squadMoodBoosts[squadId] || 0) + STRAY_MOOD_BONUS_EM05;
    state.events.push({
        type: "stray-joined-squad",
        animalId: animal.id,
        squadId,
        moodDelta: STRAY_MOOD_BONUS_EM05,
        moodRef: "EM05",
        hour: state.hour
    });
    return {
        ok: true,
        animalId: animal.id,
        squadId,
        moodDelta: STRAY_MOOD_BONUS_EM05,
        moodRef: "EM05"
    };
}

/**
 * Trigger town fleeing: dogs run alongside people, cats hide, birds flush, chickens scatter.
 */
export function triggerTownAnimalFlee(state, refugePoint = { x: 0, y: 0 }) {
    state.townFleeing = true;
    const reactions = [];
    for (const animal of state.animals) {
        if (!animal.alive) continue;
        const spec = ANIMAL_SPECIES[animal.species];
        if (spec.fleeBehavior === "flee-with-people") {
            animal.behavior = "flee-with-people";
            animal.hidden = false;
            animal.flying = false;
            const dx = refugePoint.x - animal.x;
            const dy = refugePoint.y - animal.y;
            const d = Math.hypot(dx, dy) || 1;
            animal.vx = (dx / d) * spec.speedTilesPerSec;
            animal.vy = (dy / d) * spec.speedTilesPerSec;
        } else if (spec.fleeBehavior === "hide") {
            animal.behavior = "hide";
            animal.hidden = true;
            animal.vx = 0;
            animal.vy = 0;
        } else if (spec.fleeBehavior === "fly-up") {
            animal.behavior = "fly-up";
            animal.flying = true;
            animal.flushCount += 1;
            animal.lastSoundCue = "pigeon-wings";
        } else if (spec.fleeBehavior === "scatter") {
            animal.behavior = "scatter";
            animal.clucking = Boolean(spec.clucksOnScatter);
            animal.scatterCount += 1;
            if (spec.clucksOnScatter) animal.lastSoundCue = "chicken-cluck";
        } else if (spec.fleeBehavior === "stand-braying") {
            animal.behavior = "stand-braying";
            animal.lastSoundCue = "donkey-bray";
        }
        reactions.push({ animalId: animal.id, species: animal.species, behavior: animal.behavior, hidden: animal.hidden });
    }
    state.events.push({ type: "town-flee", hour: state.hour, count: reactions.length });
    return reactions;
}

/**
 * Calm the town after danger passes.
 */
export function calmTownAnimals(state) {
    state.townFleeing = false;
    for (const animal of state.animals) {
        if (!animal.alive) continue;
        if (animal.attachedSquadId) {
            animal.behavior = "follow-squad";
            continue;
        }
        animal.hidden = false;
        animal.flying = false;
        animal.barking = false;
        animal.clucking = false;
        animal.behavior = animal.species === "caged-bird" ? "perched" : "idle";
        animal.vx = 0;
        animal.vy = 0;
    }
}

/**
 * Advance animal AI, hours, vehicle scattering, night guard barking and pigeon flushing.
 *
 * `context`:
 * - `dtSec`: elapsed simulation seconds
 * - `hour`: 0..24 hour of day
 * - `vehicles`: [{ id, x, y, vx, vy, isTank }]
 * - `strangers`: [{ id, x, y, hostile }]
 * - `guards`: [{ id, x, y, sleeping }]
 * - `shots`: [{ x, y, loud }]
 * - `squads`: [{ id, x, y }]
 * - `weather`: optional weather override
 */
export function stepTownAnimals(state, context = {}) {
    const dt = Math.max(0, Number(context.dtSec) || 0.25);
    if (Number.isFinite(context.hour)) state.hour = ((context.hour % 24) + 24) % 24;
    if (context.weather) state.weather = context.weather;

    const hourBand = getHourBand(state.hour);
    const isNight = hourBand === "night" || hourBand === "midnight";
    const isWarmMidday = hourBand === "noon" || hourBand === "afternoon";

    const vehicles = Array.isArray(context.vehicles) ? context.vehicles : [];
    const strangers = Array.isArray(context.strangers) ? context.strangers : [];
    const guards = Array.isArray(context.guards) ? context.guards : [];
    const shots = Array.isArray(context.shots) ? context.shots : [];
    const squads = Array.isArray(context.squads) ? context.squads : [];
    const squadMap = new Map(squads.map((s) => [s.id, s]));

    const tileMap = context.tileMap || null;
    const town = context.town || null;
    const allTowns = context.allTowns || null;
    const tryMoveAnimal = (animal, nx, ny) => {
        const rx = Math.round(nx * 100) / 100;
        const ry = Math.round(ny * 100) / 100;
        if (!tileMap || animal.elevation !== "ground" || animal.flying) {
            animal.x = rx;
            animal.y = ry;
            return true;
        }
        const ax = Math.floor(animal.x);
        const ay = Math.floor(animal.y);
        const bx = Math.floor(rx);
        const by = Math.floor(ry);
        const sameTile = ax === bx && ay === by;
        if (!isPassableGroundTile(tileMap, bx, by, { kind: "animal" })) return false;
        if (!sameTile && (Math.abs(ax - bx) + Math.abs(ay - by) > 1 || tileMap.isCliffEdge?.(ax, ay, bx, by))) {
            return false;
        }
        animal.x = rx;
        animal.y = ry;
        return true;
    };

    const stepEvents = [];
    const wokenGuards = new Set(state.wokenGuardIds);
    const rng = createRng(state.rngState || state.seed);

    for (const animal of state.animals) {
        if (!animal.alive) continue;
        if (tileMap && animal.elevation === "ground" && !animal.flying) {
            if (!isPassableGroundTile(tileMap, Math.floor(animal.x), Math.floor(animal.y), { kind: "animal" })) {
                const safe = findNearestDoor(tileMap, animal.x, animal.y, town, allTowns, { kind: "animal" });
                if (safe) {
                    animal.x = Math.round(safe.x * 100) / 100;
                    animal.y = Math.round(safe.y * 100) / 100;
                    animal.homeX = animal.x;
                    animal.homeY = animal.y;
                }
            }
        }
        const spec = ANIMAL_SPECIES[animal.species];

        if (animal.alertTimerSec > 0) {
            animal.alertTimerSec = Math.max(0, animal.alertTimerSec - dt);
            if (animal.alertTimerSec === 0) {
                animal.barking = false;
                animal.clucking = false;
                if (animal.behavior === "scatter" || animal.behavior === "fly-up") {
                    animal.flying = false;
                    if (!state.townFleeing && !animal.attachedSquadId) {
                        animal.behavior = "idle";
                    }
                }
            }
        }

        // Attached stray follows its squad
        if (animal.attachedSquadId) {
            const squad = squadMap.get(animal.attachedSquadId);
            if (squad) {
                const dx = squad.x - 1 - animal.x;
                const dy = squad.y - 1 - animal.y;
                const d = Math.hypot(dx, dy);
                if (d > 0.3) {
                    const move = Math.min(d, spec.speedTilesPerSec * dt);
                    tryMoveAnimal(animal, animal.x + (dx / d) * move, animal.y + (dy / d) * move);
                }
                animal.behavior = "follow-squad";
                animal.hidden = false;
                continue;
            }
        }

        // Fleeing state moves fleeing dogs toward their destination
        if (state.townFleeing) {
            if (animal.behavior === "flee-with-people") {
                tryMoveAnimal(animal, animal.x + animal.vx * dt, animal.y + animal.vy * dt);
            }
            continue;
        }

        // Chickens & ducks scatter before vehicles and ALWAYS survive
        if (animal.species === "chicken" || animal.species === "duck") {
            let scattered = false;
            for (const veh of vehicles) {
                const d = dist(animal.x, animal.y, veh.x, veh.y);
                if (d <= 4.5) {
                    // Dodge perpendicular to vehicle velocity (or away radially if stationary)
                    let px = animal.x - veh.x;
                    let py = animal.y - veh.y;
                    const vSpeed = Math.hypot(veh.vx || 0, veh.vy || 0);
                    if (vSpeed > 0.05) {
                        const nx = -veh.vy / vSpeed;
                        const ny = veh.vx / vSpeed;
                        const side = (px * nx + py * ny) >= 0 ? 1 : -1;
                        px = nx * side;
                        py = ny * side;
                    }
                    const norm = Math.hypot(px, py) || 1;
                    const jump = Math.max(2.2, spec.speedTilesPerSec * dt * 2.5);
                    if (!tileMap) {
                        animal.x = Math.round((animal.x + (px / norm) * jump) * 100) / 100;
                        animal.y = Math.round((animal.y + (py / norm) * jump) * 100) / 100;
                    } else {
                        for (const frac of [1, 0.5, 0.25]) {
                            const tx = animal.x + (px / norm) * jump * frac;
                            const ty = animal.y + (py / norm) * jump * frac;
                            if (isPassableGroundTile(tileMap, Math.floor(tx), Math.floor(ty), { kind: "animal" })) {
                                animal.x = Math.round(tx * 100) / 100;
                                animal.y = Math.round(ty * 100) / 100;
                                break;
                            }
                        }
                    }
                    animal.vx = (px / norm) * spec.speedTilesPerSec;
                    animal.vy = (py / norm) * spec.speedTilesPerSec;
                    animal.behavior = "scatter";
                    animal.clucking = Boolean(spec.clucksOnScatter);
                    animal.lastSoundCue = spec.clucksOnScatter ? "chicken-cluck" : "duck-quack";
                    animal.alertTimerSec = 3;
                    animal.scatterCount += 1;
                    animal.alive = true; // Guaranteed survival
                    const ev = {
                        type: animal.species === "chicken" ? "chicken-scatter" : "duck-scatter",
                        animalId: animal.id,
                        vehicleId: veh.id,
                        soundCue: animal.lastSoundCue,
                        survived: true,
                        hour: state.hour
                    };
                    stepEvents.push(ev);
                    state.events.push(ev);
                    scattered = true;
                    break;
                }
            }
            if (scattered) continue;
        }

        // Pigeons fly up when tanks roll in or shots ring out
        if (animal.species === "pigeon") {
            const tankNear = vehicles.some((v) => v.isTank && dist(animal.x, animal.y, v.x, v.y) <= spec.detectRangeTiles);
            const shotNear = shots.some((s) => dist(animal.x, animal.y, s.x, s.y) <= spec.detectRangeTiles + 4);
            if (tankNear || shotNear) {
                animal.flying = true;
                animal.behavior = "fly-up";
                animal.alertTimerSec = 5;
                animal.flushCount += 1;
                animal.lastSoundCue = "pigeon-wings";
                const ev = {
                    type: "pigeons-flushed",
                    animalId: animal.id,
                    cause: tankNear ? "tank" : "shot",
                    earlyWarning: true,
                    hour: state.hour
                };
                stepEvents.push(ev);
                state.events.push(ev);
                continue;
            }
        }

        // Dogs bark at strangers (especially at night, waking sleeping guards — U20)
        if (animal.species === "stray-dog" || animal.species === "dog-lead") {
            const intruder = strangers.find((st) => dist(animal.x, animal.y, st.x, st.y) <= spec.detectRangeTiles);
            if (intruder) {
                animal.barking = true;
                animal.behavior = "barking";
                animal.alertTimerSec = 4;
                animal.barkCount += 1;
                animal.lastSoundCue = "dog-bark";
                const woke = [];
                if (isNight) {
                    for (const g of guards) {
                        if (g.sleeping && dist(animal.x, animal.y, g.x, g.y) <= 14) {
                            g.sleeping = false;
                            g.wokenBy = animal.id;
                            wokenGuards.add(g.id);
                            woke.push(g.id);
                        }
                    }
                }
                const ev = {
                    type: isNight ? "dog-bark-night" : "dog-bark",
                    animalId: animal.id,
                    strangerId: intruder.id,
                    earlyWarning: dist(animal.x, animal.y, intruder.x, intruder.y) > HUMAN_NIGHT_DETECT_RANGE_TILES,
                    wokeGuardIds: woke,
                    guardRef: woke.length > 0 ? "U20" : null,
                    hour: state.hour
                };
                stepEvents.push(ev);
                state.events.push(ev);
                continue;
            }
        }

        // Daily rhythm when calm
        if (animal.species === "caged-bird") {
            animal.behavior = isNight ? "sleeping" : "singing";
        } else if (animal.species === "stray-dog") {
            if (squads.length > 0 && hourBand !== "midnight" && !isWarmMidday) {
                const nearSquad = squads.find((s) => dist(animal.x, animal.y, s.x, s.y) <= 8);
                if (nearSquad) {
                    animal.behavior = "follow-soldiers";
                    const dx = nearSquad.x - animal.x;
                    const dy = nearSquad.y - animal.y;
                    const d = Math.hypot(dx, dy) || 1;
                    if (d > 2) {
                        const move = Math.min(d - 2, spec.speedTilesPerSec * dt);
                        tryMoveAnimal(animal, animal.x + (dx / d) * move, animal.y + (dy / d) * move);
                    }
                    continue;
                }
            }
            animal.behavior = isWarmMidday ? "sleep-shade" : isNight ? "patrol-watch" : "wander";
        } else if (animal.species === "cat") {
            animal.behavior = isWarmMidday ? "nap-wall" : isNight ? "prowl-roof" : "perched";
        } else if (animal.species === "pigeon") {
            animal.behavior = isNight ? "roost" : "peck-square";
        } else if (animal.species === "chicken" || animal.species === "duck") {
            animal.behavior = isNight ? "roost" : "forage";
        } else if (animal.species === "goat" || animal.species === "donkey") {
            animal.behavior = isNight ? "rest" : "graze";
        } else if (animal.species === "dog-lead") {
            animal.behavior = isNight ? "sleep-home" : "walk-on-lead";
        }

        // Gentle bounded wander so creatures feel alive without crossing the map
        if (!isNight && animal.species !== "caged-bird" && animal.behavior !== "sleep-shade" && animal.behavior !== "nap-wall") {
            const jx = (rng() - 0.5) * 0.25 * dt;
            const jy = (rng() - 0.5) * 0.25 * dt;
            const nx = animal.x + jx;
            const ny = animal.y + jy;
            if (dist(nx, ny, animal.homeX, animal.homeY) <= 4.5) {
                tryMoveAnimal(animal, nx, ny);
            }
        }
    }

    state.wokenGuardIds = Array.from(wokenGuards);
    state.rngState = Math.floor(rng() * 0xffffffff);
    return {
        hourBand,
        drawnCount: getDrawnAnimals(state).length,
        events: stepEvents,
        wokenGuardIds: state.wokenGuardIds
    };
}

/**
 * Filter potential combat/hunt targets so town-owned animals are never targeted by auto-fire or hunting.
 */
export function filterAutoFireTargets(candidates = []) {
    return candidates.filter((unit) => {
        if (!unit) return false;
        if (unit.townOwned && (unit.autoFireTargetable === false || unit.huntableByAccident === false)) {
            return false;
        }
        return true;
    });
}

/**
 * Deterministic save/load helpers.
 */
export function serializeTownAnimals(state) {
    return JSON.stringify(state);
}

export function deserializeTownAnimals(raw) {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return {
        ...parsed,
        animals: (parsed.animals || []).map((a) => ({ ...a })),
        events: (parsed.events || []).map((e) => ({ ...e })),
        wokenGuardIds: [...(parsed.wokenGuardIds || [])],
        squadMoodBoosts: { ...(parsed.squadMoodBoosts || {}) }
    };
}
