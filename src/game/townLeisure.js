/**
 * TW32 — Townspeople play cards, eat outside, smoke, flirt and camp.
 *
 * Pure deterministic ESM module (zero bare `.json` imports, zero DOM/PIXI deps).
 * `TOWN_LEISURE_DATA` mirrors `public/assets/data/town-leisure.json`
 * (verified equal in Jest).
 */

export const TOWN_LEISURE_DATA = {
    activities: [
        {
            id: "cards-cafe",
            category: "cards",
            label: "Cards or dominoes outside the cafe",
            places: ["cafe", "square"],
            hours: [13, 18],
            allowedWeather: ["sunny", "cloudy", "heatwave"],
            adultsOnly: false,
            roles: ["elder"],
            minParticipants: 2,
            maxParticipants: 4,
            animId: "civ_play_cards",
            moodLift: 2,
            regions: ["temperate", "coastal", "jungle"]
        },
        {
            id: "backgammon-tea",
            category: "cards",
            label: "Tea and backgammon",
            places: ["cafe", "square", "courtyard"],
            hours: [14, 21],
            allowedWeather: ["sunny", "cloudy", "heatwave"],
            adultsOnly: false,
            roles: ["elder", "worker"],
            minParticipants: 2,
            maxParticipants: 2,
            animId: "civ_tea_backgammon",
            moodLift: 2,
            regions: ["desert"]
        },
        {
            id: "eat-wall-noon",
            category: "eat-outside",
            label: "Workers eating on a wall at noon",
            places: ["wall", "workplace", "main-street"],
            hours: [11, 14],
            allowedWeather: ["sunny", "cloudy"],
            adultsOnly: false,
            roles: ["worker"],
            minParticipants: 1,
            maxParticipants: 3,
            animId: "civ_sit_eat",
            moodLift: 1,
            regions: ["temperate", "desert", "coastal", "jungle"]
        },
        {
            id: "garden-table",
            category: "eat-outside",
            label: "Family meal at a garden table",
            places: ["garden", "home"],
            hours: [12, 20],
            allowedWeather: ["sunny", "cloudy"],
            adultsOnly: false,
            roles: ["adult", "elder", "child"],
            minParticipants: 2,
            maxParticipants: 5,
            animId: "civ_sit_eat_table",
            moodLift: 2,
            regions: ["temperate", "coastal"]
        },
        {
            id: "park-picnic",
            category: "eat-outside",
            label: "Picnic in the park",
            places: ["park"],
            hours: [11, 17],
            allowedWeather: ["sunny", "cloudy"],
            adultsOnly: false,
            roles: ["adult", "child"],
            minParticipants: 2,
            maxParticipants: 4,
            animId: "civ_picnic",
            moodLift: 3,
            regions: ["temperate", "coastal"]
        },
        {
            id: "market-hot-stall",
            category: "eat-outside",
            label: "Market stall serving hot food",
            places: ["market", "square"],
            hours: [7, 20],
            allowedWeather: ["sunny", "cloudy", "rain", "snow"],
            adultsOnly: false,
            roles: ["adult", "worker", "elder", "child"],
            minParticipants: 1,
            maxParticipants: 4,
            animId: "civ_eat_standing",
            moodLift: 2,
            regions: ["temperate", "desert", "winter", "jungle", "coastal"]
        },
        {
            id: "winter-stove-soup",
            category: "eat-outside",
            label: "Stove and hot soup",
            places: ["square", "market", "shelter"],
            hours: [11, 21],
            allowedWeather: ["snow", "cloudy", "sunny"],
            adultsOnly: false,
            roles: ["adult", "worker", "elder", "child"],
            minParticipants: 2,
            maxParticipants: 4,
            animId: "civ_warm_soup",
            moodLift: 3,
            regions: ["winter"]
        },
        {
            id: "smoke-break",
            category: "smoke",
            label: "Smoke break by doorway or bus stop",
            places: ["doorway", "bus-stop", "workplace"],
            hours: [7, 22],
            allowedWeather: ["sunny", "cloudy", "rain", "snow", "heatwave"],
            adultsOnly: true,
            roles: ["adult", "worker", "elder"],
            minParticipants: 1,
            maxParticipants: 2,
            animId: "civ_smoke",
            moodLift: 1,
            regions: ["temperate", "desert", "winter", "jungle", "coastal"]
        },
        {
            id: "flirt-bench-fountain",
            category: "flirt",
            label: "Couple talking on a bench or at the fountain",
            places: ["bench", "fountain", "park", "square"],
            hours: [17, 22],
            allowedWeather: ["sunny", "cloudy", "heatwave"],
            adultsOnly: true,
            roles: ["adult"],
            minParticipants: 2,
            maxParticipants: 2,
            animId: "civ_flirt",
            moodLift: 2,
            regions: ["temperate", "desert", "jungle", "coastal"]
        },
        {
            id: "evening-dance",
            category: "flirt",
            label: "Evening dance in the square",
            places: ["square", "hall", "cafe"],
            hours: [19, 23],
            allowedWeather: ["sunny", "cloudy"],
            adultsOnly: true,
            roles: ["adult"],
            minParticipants: 2,
            maxParticipants: 6,
            animId: "civ_dance",
            moodLift: 3,
            regions: ["temperate", "coastal", "jungle"]
        },
        {
            id: "camp-hiker-tent",
            category: "camp-sleep",
            label: "Hikers and scouts with tents in quiet times",
            places: ["edge", "park", "camp-site"],
            hours: [18, 24],
            allowedWeather: ["sunny", "cloudy"],
            adultsOnly: false,
            roles: ["adult", "child"],
            minParticipants: 1,
            maxParticipants: 3,
            animId: "civ_camp_tent",
            moodLift: 2,
            regions: ["temperate", "desert", "coastal"]
        },
        {
            id: "camp-herder-fire",
            category: "camp-sleep",
            label: "Herders warming by a fire",
            places: ["edge", "farm", "camp-site"],
            hours: [19, 24],
            allowedWeather: ["sunny", "cloudy", "snow"],
            adultsOnly: false,
            roles: ["adult", "elder"],
            minParticipants: 1,
            maxParticipants: 3,
            animId: "civ_fire_rest",
            moodLift: 2,
            regions: ["temperate", "desert", "winter"]
        },
        {
            id: "camp-jungle-hammock",
            category: "camp-sleep",
            label: "Resting in hammocks",
            places: ["garden", "edge", "courtyard"],
            hours: [12, 23],
            allowedWeather: ["sunny", "cloudy", "heatwave"],
            adultsOnly: false,
            roles: ["adult", "elder", "worker"],
            minParticipants: 1,
            maxParticipants: 2,
            animId: "civ_hammock",
            moodLift: 2,
            regions: ["jungle"]
        },
        {
            id: "camp-shelter-sleep",
            category: "camp-sleep",
            label: "Displaced residents resting in shelter (GV47)",
            places: ["shelter"],
            hours: [0, 24],
            allowedWeather: ["sunny", "cloudy", "rain", "snow", "heatwave", "storm"],
            adultsOnly: false,
            roles: ["adult", "elder", "child", "worker"],
            minParticipants: 1,
            maxParticipants: 6,
            animId: "civ_shelter_sleep",
            moodLift: 1,
            regions: ["temperate", "desert", "winter", "jungle", "coastal"]
        },
        {
            id: "watchman-nap",
            category: "camp-sleep",
            label: "Night watchman asleep on his chair",
            places: ["gate", "doorway", "square"],
            hours: [0, 5],
            allowedWeather: ["sunny", "cloudy", "heatwave"],
            adultsOnly: true,
            roles: ["worker", "elder"],
            minParticipants: 1,
            maxParticipants: 1,
            animId: "civ_chair_sleep",
            moodLift: 0,
            regions: ["temperate", "desert", "winter", "jungle", "coastal"]
        }
    ],
    weddingMeetingsThreshold: 3,
    flirtSuccessChancePercent: 60,
    maxActiveScenesCap: 24
};

function createRng(seed) {
    let s = (Number(seed) || 1) >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function pairKey(a, b) {
    return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function isHourInRange(hour, [start, end]) {
    const h = ((Number(hour) % 24) + 24) % 24;
    if (start === 0 && end === 24) return true;
    return h >= start && h < end;
}

/**
 * Initialise leisure scheduler state for a town.
 */
export function initTownLeisure(options = {}) {
    return {
        townId: options.townId || "town-1",
        seed: Number.isFinite(options.seed) ? options.seed : 42,
        rngState: Number.isFinite(options.seed) ? options.seed : 42,
        region: options.region || "temperate",
        peopleShownLimit: Number.isFinite(options.peopleShownLimit) ? Math.max(0, options.peopleShownLimit) : 40,
        affectsMatch: false,
        alarmActive: false,
        activeScenes: [],
        pairMeetings: {},
        weddingCandidates: [],
        events: []
    };
}

/**
 * Query activities allowed at a given hour, weather, region and available places.
 */
export function getEligibleActivities(options = {}, data = TOWN_LEISURE_DATA) {
    const hour = Number.isFinite(options.hour) ? options.hour : 12;
    const weather = options.weather || "sunny";
    const region = options.region || "temperate";
    const places = Array.isArray(options.places) ? new Set(options.places) : null;

    return data.activities.filter((act) => {
        if (!act.regions.includes(region)) return false;
        if (!isHourInRange(hour, act.hours)) return false;
        if (!act.allowedWeather.includes(weather)) return false;
        if (places && !act.places.some((p) => places.has(p))) return false;
        return true;
    });
}

/**
 * Clear every active leisure scene immediately (shots, tanks, or alarm).
 */
export function triggerLeisureAlarm(state, reason = "alarm") {
    const cleared = state.activeScenes.length;
    state.alarmActive = true;
    state.activeScenes = [];
    state.events.push({ type: "leisure-alarm-cleared", reason, cleared });
    return { cleared, alarmActive: true };
}

/**
 * Lift the alarm once danger passes.
 */
export function clearLeisureAlarm(state) {
    state.alarmActive = false;
    state.events.push({ type: "leisure-alarm-lifted" });
}

/**
 * Deterministically schedule leisure scenes for the current tick.
 * Strictly forbids children in `smoke` and `flirt` scenes and enforces `peopleShownLimit`.
 */
export function scheduleTownLeisure(state, context = {}, data = TOWN_LEISURE_DATA) {
    if (context.alarmActive || context.shotsNearby || context.tanksNearby) {
        triggerLeisureAlarm(
            state,
            context.shotsNearby ? "shots" : context.tanksNearby ? "tanks" : "alarm"
        );
        return { activeScenes: [], alarmActive: true, drawnPeople: 0 };
    }
    state.alarmActive = false;

    const hour = Number.isFinite(context.hour) ? context.hour : 12;
    const weather = context.weather || "sunny";
    const region = context.region || state.region || "temperate";
    const places = Array.isArray(context.places) ? context.places : null;
    const residents = Array.isArray(context.residents) ? context.residents : [];
    const maxPeople = Number.isFinite(context.peopleShownLimit)
        ? Math.max(0, context.peopleShownLimit)
        : state.peopleShownLimit;

    const rng = createRng(context.seed !== undefined ? context.seed : state.seed + Math.floor(hour * 100));
    const eligible = getEligibleActivities({ hour, weather, region, places }, data);

    const usedResidents = new Set();
    const scenes = [];
    let drawnPeople = 0;

    for (const act of eligible) {
        if (scenes.length >= data.maxActiveScenesCap || drawnPeople >= maxPeople) break;

        const candidates = residents.filter((r) => {
            if (!r || !r.id || usedResidents.has(r.id)) return false;
            const isChild = r.role === "child" || r.ageGroup === "child";
            if (act.adultsOnly && isChild) return false;
            if (act.category === "smoke" || act.category === "flirt") {
                if (isChild) return false; // Double hard guard: never children
            }
            if (act.id === "camp-shelter-sleep" && !r.displaced) return false;
            return act.roles.includes(r.role || (isChild ? "child" : "adult"));
        });

        if (candidates.length < act.minParticipants) continue;

        const chosen = [];
        const takeCount = Math.min(act.maxParticipants, candidates.length, maxPeople - drawnPeople);
        if (takeCount < act.minParticipants) continue;

        for (let i = 0; i < takeCount; i += 1) {
            const pick = candidates[Math.floor(rng() * candidates.length)];
            if (!chosen.some((c) => c.id === pick.id)) {
                chosen.push(pick);
            }
        }
        // Fill deterministically if random pick collided
        for (const c of candidates) {
            if (chosen.length >= takeCount) break;
            if (!chosen.some((x) => x.id === c.id)) chosen.push(c);
        }
        if (chosen.length < act.minParticipants) continue;

        for (const c of chosen) usedResidents.add(c.id);
        drawnPeople += chosen.length;

        const scene = {
            id: `${state.townId}-${act.id}-${scenes.length + 1}`,
            activityId: act.id,
            category: act.category,
            place: act.places.find((p) => !places || places.includes(p)) || act.places[0],
            animId: act.animId,
            region,
            hour,
            weather,
            adultsOnly: act.adultsOnly,
            participantIds: chosen.map((c) => c.id),
            moodLift: act.moodLift,
            outcome: null
        };

        if (act.category === "flirt" && chosen.length >= 2) {
            const wentWell = rng() * 100 < data.flirtSuccessChancePercent;
            scene.outcome = wentWell ? "warm" : "awkward";
            if (wentWell) {
                const pk = pairKey(chosen[0].id, chosen[1].id);
                const count = (state.pairMeetings[pk] || 0) + 1;
                state.pairMeetings[pk] = count;
                if (count >= data.weddingMeetingsThreshold && !state.weddingCandidates.some((w) => w.pairKey === pk)) {
                    const candidate = {
                        pairKey: pk,
                        partnerIds: [chosen[0].id, chosen[1].id],
                        meetings: count,
                        ref: "TW06"
                    };
                    state.weddingCandidates.push(candidate);
                    state.events.push({ type: "wedding-candidate-formed", ...candidate });
                }
            }
        }

        scenes.push(scene);
    }

    state.activeScenes = scenes;
    state.rngState = Math.floor(rng() * 0xffffffff);
    return { activeScenes: scenes, alarmActive: false, drawnPeople };
}

/**
 * Save/load helpers.
 */
export function serializeTownLeisure(state) {
    return JSON.stringify(state);
}

export function deserializeTownLeisure(raw) {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return {
        ...parsed,
        activeScenes: (parsed.activeScenes || []).map((s) => ({ ...s, participantIds: [...s.participantIds] })),
        pairMeetings: { ...(parsed.pairMeetings || {}) },
        weddingCandidates: (parsed.weddingCandidates || []).map((w) => ({ ...w, partnerIds: [...w.partnerIds] })),
        events: (parsed.events || []).map((e) => ({ ...e }))
    };
}
