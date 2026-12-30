/**
 * TW29 — Amusement parks and travelling fairs, laid out from single rides.
 *
 * Pure deterministic ESM module (zero bare `.json` imports, zero DOM/PIXI deps).
 */

export const PARK_SIZE_RULES = Object.freeze({
    fair: { minPieces: 5, maxPieces: 7, hasCoaster: false, travellingDays: 3 },
    park: { minPieces: 10, maxPieces: 14, hasCoaster: true, travellingDays: null },
    "city-park": { minPieces: 16, maxPieces: 22, hasCoaster: true, travellingDays: null }
});

export const MIN_AVOID_DISTANCE_TILES = 8;
export const FAIR_STAY_HOURS = 72; // 3 match days
export const WHEEL_LOOKOUT_SIGHT_BONUS_TILES = 12;

const STALL_TYPES = Object.freeze(["candy-stall", "ring-toss", "tea-stall", "organ-booth", "ticket-hut"]);
const RIDE_TYPES = Object.freeze(["carousel", "dodgems", "swing-boats", "ghost-train", "helter-skelter", "chair-o-plane"]);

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
 * Build a deterministic amusement park or travelling fair from single rides.
 */
export function buildAmusementPark(options = {}) {
    const size = PARK_SIZE_RULES[options.size] ? options.size : "park";
    const rule = PARK_SIZE_RULES[size];
    const seed = Number.isFinite(options.seed) ? options.seed : 1;
    const rng = createRng(seed);
    const origin = options.origin || { x: 20, y: 20 };

    // Keep away from hospital, school and cemetery
    const avoid = Array.isArray(options.avoidSites) ? options.avoidSites : [];
    for (const site of avoid) {
        const d = Math.hypot(origin.x - site.x, origin.y - site.y);
        if (d < MIN_AVOID_DISTANCE_TILES) {
            return { ok: false, reason: `Too close to ${site.role || "sensitive building"} (min ${MIN_AVOID_DISTANCE_TILES} tiles)` };
        }
    }

    const pieceCount = Number.isFinite(options.pieceCount)
        ? Math.max(rule.minPieces, Math.min(rule.maxPieces, options.pieceCount))
        : Math.floor(rule.minPieces + rng() * (rule.maxPieces - rule.minPieces + 1));

    const gate = { x: origin.x, y: origin.y + 6, connectsToRoad: true };
    const wheel = {
        id: `park-${seed}-ferris-wheel`,
        type: "ferris-wheel",
        x: origin.x + 4,
        y: origin.y + 2,
        hp: 200,
        footHp: 100,
        leaning: false,
        fallen: false,
        fallDir: null,
        crushedTiles: [],
        lookoutSightBonusTiles: WHEEL_LOOKOUT_SIGHT_BONUS_TILES,
        visibleFromTown: true,
        reachableByLoop: true
    };

    const rides = [wheel];
    let idx = 1;

    if (rule.hasCoaster) {
        rides.push({
            id: `park-${seed}-coaster`,
            type: "roller-coaster",
            x: origin.x + 1,
            y: origin.y,
            hp: 260,
            outerRing: true,
            trackPieces: [
                { id: "c-1", intact: true },
                { id: "c-2", intact: true },
                { id: "c-3", intact: true },
                { id: "c-4", intact: true }
            ],
            reachableByLoop: true
        });
        idx += 1;
    }

    // Ensure ghost train exists on park/city-park for soldier hiding
    if (size !== "fair") {
        rides.push({
            id: `park-${seed}-ghost-train`,
            type: "ghost-train",
            x: origin.x + 2,
            y: origin.y + 4,
            hp: 150,
            soldiersCanHide: true,
            hiddenSoldierIds: [],
            reachableByLoop: true
        });
        idx += 1;
    }

    // Fill remaining pieces alternating rides and stalls along the loop path
    for (; idx < pieceCount; idx += 1) {
        const isStall = idx % 2 === 1;
        const type = isStall
            ? STALL_TYPES[Math.floor(rng() * STALL_TYPES.length)]
            : RIDE_TYPES[Math.floor(rng() * RIDE_TYPES.length)];
        rides.push({
            id: `park-${seed}-${type}-${idx}`,
            type,
            x: origin.x + 1 + (idx % 6) * 2,
            y: origin.y + 2 + Math.floor(idx / 6) * 2,
            hp: isStall ? 60 : 120,
            soldiersCanHide: type === "ghost-train",
            hiddenSoldierIds: [],
            reachableByLoop: true
        });
    }

    // Loop path connects the gate to every ride/stall
    const loopPath = [gate, ...rides.map((r) => ({ x: r.x, y: r.y, rideId: r.id })), gate];

    return {
        ok: true,
        id: `park-${seed}`,
        seed,
        size,
        origin,
        gate,
        loopPath,
        rides,
        lamps: rides.map((r, i) => ({ id: `lamp-${i}`, x: r.x, y: r.y, lit: false })),
        powerOn: options.powerOn !== false,
        closedOvergrown: Boolean(options.closedOvergrown), // 2050 mission variant
        isTravellingFair: size === "fair",
        lorriesParked: size === "fair" ? 3 : 0,
        hoursRemaining: rule.travellingDays ? rule.travellingDays * 24 : null,
        arrived: true,
        departed: false,
        ridersCount: 0,
        organMusicActive: false,
        events: []
    };
}

/**
 * Damage the Ferris wheel foot so it leans and falls in direction `(dx, dy)`,
 * crushing tiles along its fall line; or knock out coaster track pieces.
 */
export function damageParkRide(park, rideId, amount, { hitFoot = false, fallDir = { dx: 1, dy: 0 }, coasterPieceIndex = 0 } = {}) {
    const ride = park.rides.find((r) => r.id === rideId);
    if (!ride) return { ok: false };

    if (ride.type === "ferris-wheel" && hitFoot) {
        ride.footHp = Math.max(0, ride.footHp - amount);
        if (ride.footHp <= 50 && ride.footHp > 0) ride.leaning = true;
        if (ride.footHp === 0 && !ride.fallen) {
            ride.leaning = true;
            ride.fallen = true;
            ride.fallDir = { dx: fallDir.dx, dy: fallDir.dy };
            const len = Math.hypot(fallDir.dx, fallDir.dy) || 1;
            const nx = Math.round(fallDir.dx / len);
            const ny = Math.round(fallDir.dy / len);
            ride.crushedTiles = [1, 2, 3].map((step) => ({ x: ride.x + nx * step, y: ride.y + ny * step }));
            park.events.push({ type: "wheel-fell", rideId: ride.id, fallDir: ride.fallDir, crushedTiles: ride.crushedTiles });
        }
        return { ok: true, leaning: ride.leaning, fallen: ride.fallen, crushedTiles: ride.crushedTiles };
    }

    if (ride.type === "roller-coaster" && Array.isArray(ride.trackPieces)) {
        const piece = ride.trackPieces[coasterPieceIndex];
        if (piece) piece.intact = false;
        ride.hp = Math.max(0, ride.hp - amount);
        return { ok: true, brokenPieces: ride.trackPieces.filter((p) => !p.intact).length };
    }

    ride.hp = Math.max(0, ride.hp - amount);
    return { ok: true, hp: ride.hp };
}

/**
 * Step amusement park atmosphere, power cut, night lamps revealing soldiers,
 * danger emptying, and travelling fair departure/flight.
 */
export function stepAmusementPark(park, dtHours = 1, context = {}) {
    if (context.powerOn !== undefined) park.powerOn = Boolean(context.powerOn);
    const hour = Number.isFinite(context.hour) ? ((context.hour % 24) + 24) % 24 : 18;
    const danger = Boolean(context.dangerActive);
    const isEveningOrNight = hour >= 17 || hour < 5;
    const isOpen = !park.closedOvergrown && !park.departed && park.powerOn && !danger && hour >= 10 && hour < 23;

    // Lamps shine when powered in evening/night; reveal soldiers standing inside lamp pool
    const lit = park.powerOn && !park.closedOvergrown && !park.departed && isEveningOrNight;
    for (const lamp of park.lamps) lamp.lit = lit;

    const revealedSoldierIds = [];
    if (lit && Array.isArray(context.soldiersInPark)) {
        for (const s of context.soldiersInPark) {
            if (park.lamps.some((l) => Math.hypot(l.x - s.x, l.y - s.y) <= 2)) {
                revealedSoldierIds.push(s.id);
            }
        }
    }

    if (danger) {
        park.ridersCount = 0;
        park.organMusicActive = false;
        if (park.isTravellingFair && !park.departed) {
            park.departed = true;
            park.events.push({ type: "fair-fled-danger" });
        }
    } else if (isOpen) {
        park.ridersCount = park.rides.length * 4;
        park.organMusicActive = true;
    } else {
        park.ridersCount = 0;
        park.organMusicActive = false;
    }

    // Travelling fair leaves after 3 match days
    if (park.isTravellingFair && !park.departed && park.hoursRemaining !== null) {
        park.hoursRemaining = Math.max(0, park.hoursRemaining - Math.max(0, dtHours));
        if (park.hoursRemaining === 0) {
            park.departed = true;
            park.events.push({ type: "fair-departed-schedule" });
        }
    }

    return {
        isOpen,
        lampsLit: lit,
        ridersCount: park.ridersCount,
        revealedSoldierIds,
        departed: park.departed
    };
}

export function getWheelLookoutBonus(park) {
    const wheel = park.rides.find((r) => r.type === "ferris-wheel");
    if (!wheel || wheel.fallen) return 0;
    return wheel.lookoutSightBonusTiles;
}

export function hideSoldierInGhostTrain(park, soldierId) {
    const gt = park.rides.find((r) => r.type === "ghost-train" && r.hp > 0);
    if (!gt) return { ok: false };
    if (!gt.hiddenSoldierIds.includes(soldierId)) gt.hiddenSoldierIds.push(soldierId);
    return { ok: true, rideId: gt.id };
}

export function serializeAmusementPark(park) {
    return JSON.stringify(park);
}

export function deserializeAmusementPark(raw) {
    return typeof raw === "string" ? JSON.parse(raw) : JSON.parse(JSON.stringify(raw));
}
