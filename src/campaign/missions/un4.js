/**
 * UN 4, "Hour Four" (CM23): the night of 6 May 1956. Two railway guns go north over
 * the causeway to the spur, while Geneva's missiles sow crystals on the track. At
 * 04:01 the dome of Station One opens, and one shot has to go in.
 * Story and lines: docs/expansion-2050/campaign-scripts-1950-first-war.md.
 *
 * The map is 1024 x 1024 tiles. The land of UN 3 is the middle of its southern half;
 * new are the far shore of the strait, the spur with the guns, and Station One.
 *
 * Pure deterministic module: no DOM, PixiJS or Math.random.
 */

import { MapPainter, wave } from "./mapPainter.js";

const SIZE = 1024;
/** Where the corner of the old map lies on the new one. */
const OLD = { x: 256, y: 512, size: 512 };
const YOU = "player1";
const FRONT = "player2";
const GENEVA = "player3";
const RAILWAY = "player4";

const TRACK_X = 480;
const SIDING = { tx: TRACK_X, ty: 692 };
const RAILHEAD = { tx: TRACK_X, ty: 479 };
/** The dam over the strait: a road, and the track beside it. */
const CAUSEWAY = { left: TRACK_X - 6, right: TRACK_X + 5, top: 500, bottom: 658 };
const SPUR = { tx: TRACK_X, ty: 466 };
const PITS = [{ tx: 472, ty: 466 }, { tx: 488, ty: 466 }];
const HOSPITAL = { tx: TRACK_X, ty: 461 };
const STATION = { tx: 540, ty: 392 };
/** From here a plane sees the dome, and Geneva's flak can't reach it. */
const LOOKOUT = { tx: 530, ty: 401 };
const WEST_ROAD = [[0, 452], [120, 446], [260, 458], [360, 450], [420, 456], [SPUR.tx - 14, SPUR.ty - 6]];
const STATION_ROAD = [[SPUR.tx, SPUR.ty - 10], [500, 436], [518, 418], [STATION.tx - 2, STATION.ty + 8]];
const PASS_ROAD = [[STATION.tx + 6, STATION.ty - 4], [600, 352], [700, 318], [860, 306], [1023, 280]];

/** The far shore, and the near one on either side of the old map. */
const farShore = (x) => 502 + 5 * wave(x, 0, 61, 23) + 3 * wave(x, 0, 62, 9);
const nearShore = (x) => (x < OLD.x ? 651 : 556) + 5 * wave(x, 0, 63, 27) * Math.min(1, Math.abs(x - (x < OLD.x ? OLD.x : OLD.x + OLD.size)) / 30);
const isOld = (x, y) => x >= OLD.x && x < OLD.x + OLD.size && y >= OLD.y;
const isSea = (x, y) => y > farShore(x) && y < nearShore(x);
const isShore = (x, y) => (y <= farShore(x) && y > farShore(x) - 2.5) || (y >= nearShore(x) && y < nearShore(x) + 2.5);

const near = (x, y, { tx, ty }, tiles) => Math.hypot(x - tx, y - ty) < tiles;
/** Ground that fighting needs: the spur, the station and what lies between them. */
const isKeptOpen = (x, y) => near(x, y, SPUR, 34) || near(x, y, STATION, 20) || (x > 484 && x < 548 && y > 396 && y < 456)
    || (x > 380 && x < 470 && y > 440 && y < 474);
/** The station stands in a bowl of rock that is open to the south-west and to the east. */
const isBowl = (x, y) => {
    const away = Math.hypot(x - STATION.tx, (y - STATION.ty) * 1.15) + 2 * wave(x, y, 64, 7);
    const isGate = (x < STATION.tx + 4 && y > STATION.ty - 2) || (x > STATION.tx && Math.abs(y - STATION.ty + 6) < 6);
    return away > 21 && away < 28 && !isGate;
};
const isHill = (x, y) => !isKeptOpen(x, y) && wave(x, y, 65, 26) + 0.35 * wave(x, y, 66, 8) > (y < 330 ? 0.34 : 0.62);

export function paintUn4Map() {
    const painter = new MapPainter({ width: SIZE, height: SIZE, seed: 195004, biome: "desert", name: "Coastal Strait" })
        .fill((x, y) => !isOld(x, y) && isSea(x, y), "water-1")
        // The old map begins with the sea; the strip along it joins the two
        .fill((x, y) => isOld(x, y) && y < 556, "water-1")
        .fill((x, y) => !isOld(x, y) && isShore(x, y), "shore-1")
        .fill((x, y) => !isOld(x, y) && !isSea(x, y) && !isShore(x, y) && (isBowl(x, y) || isHill(x, y)), "rock-1")
        .wearDown("rock-1")
        .track(WEST_ROAD, "dirt-1", 2)
        .track(STATION_ROAD, "road-1", 2)
        .track(PASS_ROAD, "road-1", 2)
        .track([[CAUSEWAY.left + 2, CAUSEWAY.top + 2], [CAUSEWAY.left + 2, SPUR.ty + 8]], "road-1", 2)
        .scatter((x, y) => !isOld(x, y) && !isKeptOpen(x, y) && wave(x, y, 67, 13) > 0.45, "tree-1", 0.06)
        .pit({ id: "spur-iron-pit", x: 444, y: 482, resourceType: "steel", rampDirection: "east" })
        .pit({ id: "spur-stone-pit", x: 510, y: 482, resourceType: "concrete", rampDirection: "west" })
        .herd({ id: "spur-goats", x: 430, y: 430 })
        .crystals({ x: 590, y: 432, radius: 11 })
        .crystals({ x: 410, y: 380, radius: 9 });
    return {
        ...painter.finish({
            startingPositions: [{ x: OLD.x + 171, y: OLD.y + 186 }],
            keepClear: [SPUR, RAILHEAD, HOSPITAL, STATION, LOOKOUT, ...PITS].map(({ tx, ty }) => ({ x: tx, y: ty })),
            coast: true
        }),
        overOld: causeway()
    };
}

/** What four years of engineers have built into the old sea. */
function causeway() {
    const tiles = [];
    for (let y = CAUSEWAY.top; y <= CAUSEWAY.bottom; y++) {
        for (let x = CAUSEWAY.left; x <= CAUSEWAY.right; x++) {
            const isRoad = x === CAUSEWAY.left + 1 || x === CAUSEWAY.left + 2;
            tiles.push({ x, y, tile: isRoad ? "road-1" : "sand-5" });
        }
    }
    return tiles;
}

const say = (speaker, text, channel = "command") => ({ type: "message", channel, speaker, text });
const hollis = (text) => say("Col. Hollis", text);
const unit = (owner, type, tx, ty, count = 1, tag = undefined) => ({ kind: "unit", type, owner, tx, ty, count, ...(tag && { tag }) });
const building = (owner, type, tx, ty, tag = undefined) => ({ kind: "building", type, owner, tx, ty, ...(tag && { tag }) });
const force = (side, tag, from, fighters, target, via) => [
    { type: "spawn", side, spawns: fighters.map(([type, count], i) => unit(side, type, from.tx, from.ty + i * 3, count, tag)) },
    { type: "attack-move", side, tag, target, ...(via && { via }) }
];
const box = ({ tx, ty }, across, down = across) => ({ x: tx - across, y: ty - down, width: across * 2 + 1, height: down * 2 + 1 });

/** Crystals across the track: no train gets past them. */
const NORTH_PATCH = { tx: TRACK_X, ty: 522 };
const SOUTH_PATCH = { tx: TRACK_X, ty: 596 };
const patch = ({ tx, ty }) => [[0, -2], [-1, -1], [0, -1], [1, -1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [0, 2]]
    .map(([dx, dy]) => ({ tx: tx + dx, ty: ty + dy }));
const splinter = (target) => [
    { type: "splinter-strike", side: GENEVA, target },
    { type: "grow-crystal", tiles: patch(target) }
];

const train = (id, arrivalResources = undefined) => ({
    id,
    owner: RAILWAY,
    unitType: "train",
    count: 1,
    tag: id,
    waitsForEvent: true,
    spawnAtSeconds: 0,
    intervalSeconds: 0,
    spawn: { tx: SIDING.tx, ty: SIDING.ty - 3 },
    waypoints: [660, 620, 580, 540, 500, RAILHEAD.ty].map((ty) => ({ tx: TRACK_X, ty })),
    arrivalRadiusTiles: 2,
    cratesPerTruck: 0,
    speedShare: 0.45,
    stopsAtCrystal: true,
    ...(arrivalResources && { arrivalResources })
});
const GUN_TRAINS = ["gun-train-1", "gun-train-2"];
const TRAINS = ["gun-train-1", "supply-train", "gun-train-2"];
const gunInPit = (trainId, pit, line) => ({
    id: `${trainId}-in`,
    trigger: { type: "convoy", convoyId: trainId, stage: "arrived" },
    actions: [{ type: "spawn", side: YOU, spawns: [building(YOU, "railway-siege-gun", pit.tx, pit.ty, "siege-gun")] }, hollis(line)]
});

const WEST_RAIDERS = { tx: 372, ty: 450 };
const NORTH_GATE = { tx: 526, ty: 410 };
const WARN = { delayAfterWarning: true };
/** Match seconds at which it is 04:00. The clock of the story starts at 03:30. */
const FULL_LOAD_AT = 1140;

export function buildUn4(campaign, meta) {
    return {
        id: meta.id,
        campaignId: campaign.id,
        era: "1950",
        faction: campaign.faction,
        missionNumber: meta.missionNumber,
        title: meta.title,
        autosaveOnGoal: true,
        allowSaveAnytime: true,
        allowNoBase: true,
        introduces: ["heavy-gun-tank", "railway-siege-gun"],
        hint: "Keep the Crystal Burners beside the track, a Spotter Plane south-west of the dome, and both guns on Hold fire until it opens.",
        briefing: {
            title: meta.title,
            location: meta.location,
            date: meta.date,
            speaker: meta.speaker,
            summary: meta.summary,
            paragraphs: [
                "Four hundred tons to Geneva alone, more than both armies burned in four years. Then in January they pulled the handle on an entire European capital because its parliament voted the wrong way. Twelve towers, one circuit, charging tonight at four o'clock.",
                "People ask why we don't fly one more silver bomber from the Atomic Field. After our one-day leaflet warning in fifty-four, their gun computers locked the bomber's speed and height. One engine trailed smoke all the way home. Nobody can shoot down a railway shell.",
                "Two guns go by rail over the causeway to the spur. Clear any Splinter crystal off the track, and hold the spotters steady. A tower is weakest in its first minute at full load. Wait until the dome opens, then fire.",
                "The Council voted. We protect everyone, or we protect no one. I was going to bring this tea glass back."
            ]
        },
        players: [
            { id: YOU, faction: "factionA", type: "human", isHuman: true, team: "1", colorIndex: 0, startIndex: 0 },
            { id: FRONT, faction: "factionB", type: "script", isHuman: false, team: "2", colorIndex: 1 },
            { id: GENEVA, faction: "factionC", type: "script", isHuman: false, team: "3", colorIndex: 2 },
            { id: RAILWAY, faction: "factionA", type: "script", isHuman: false, team: "1", colorIndex: 4 }
        ],
        // The second missile should find the second train on its way, on every level
        difficultyOverrides: { easy: { events: { "second-splinter": { atSeconds: 655 }, "gate-attack": { atSeconds: 1000, count: 1 }, "last-raid": { atSeconds: 1120 } } }, hard: { events: { "last-raid": { count: 2 } } } },
        map: {
            size: SIZE,
            seed: meta.seed,
            biome: meta.biome,
            startingTier: 4,
            startingResources: { food: 120, concrete: 140, steel: 200, diesel: 200, copper: 110, crystal: 40, "dirty-energy": 30, "clean-energy": 12 }
        },
        towns: [],
        grow: { direction: meta.growDirection, seed: meta.seed, biome: meta.biome },
        // In the tiles of the old map: the wall of Sector Four and the radar behind it
        baseDamage: {
            cause: "Four years of shells from the crater road",
            seed: meta.seed,
            destroyed: [],
            damaged: [
                { types: ["radar-station"], healthShare: 0.5, reason: "Shelled since 1952" },
                { area: { x: 186, y: 184, width: 8, height: 4 }, types: ["blast-wall", "pillbox"], healthShare: 0.5, reason: "The northernmost bastion, hit most of all" }
            ]
        },
        spawns: [
            building(RAILWAY, "rail-station", SIDING.tx, SIDING.ty + 3, "siding"),
            { kind: "line", type: "railway", owner: RAILWAY, tx: SIDING.tx, ty: SIDING.ty, to: { tx: RAILHEAD.tx, ty: RAILHEAD.ty } },
            // The camp on the spur
            building(YOU, "coal-power-station", 476, 471),
            building(YOU, "ridge-turbine", 483, 471),
            building(YOU, "ridge-turbine", 484, 459), // the guns take clean power only
            building(YOU, "field-hospital", HOSPITAL.tx, HOSPITAL.ty, "spur-hospital"),
            building(YOU, "airfield", 491, 472),
            building(YOU, "flak-pit", 467, 470),
            building(YOU, "flak-pit", 494, 463),
            building(YOU, "pillbox", 468, 456),
            building(YOU, "pillbox", 480, 454),
            building(YOU, "pillbox", 492, 455),
            building(YOU, "twin-gun-battery", 462, 462),
            unit(YOU, "spotter-plane", 491, 470, 2),
            unit(YOU, "builder", 474, 485),
            unit(YOU, "heavy-gun-tank", 484, 450, 2),
            unit(YOU, "line-tank", 474, 451, 4),
            unit(YOU, "containment-rifleman", 478, 457, 8),
            unit(YOU, "field-engineer", 482, 475, 2),
            unit(YOU, "crystal-burner", 477, 489, 3),
            unit(YOU, "recovery-tank", 486, 477),
            unit(YOU, "supply-truck", 473, 477, 2),
            // Station One and two towers of the ring
            { ...building(GENEVA, "station-one", STATION.tx, STATION.ty, "station-one"), setpieceAnimation: "charging" },
            building(GENEVA, "power-tower", STATION.tx - 12, STATION.ty - 11, "ring"),
            building(GENEVA, "power-tower", STATION.tx + 11, STATION.ty + 9, "ring"),
            building(GENEVA, "oerlikon-flak-post", STATION.tx + 9, STATION.ty - 3),
            building(GENEVA, "oerlikon-flak-post", STATION.tx + 1, STATION.ty - 13),
            building(GENEVA, "autocannon-pillbox", 524, 414, "gate"),
            building(GENEVA, "autocannon-pillbox", 532, 417, "gate"),
            unit(GENEVA, "precision-tank", 530, 411, 2, "gate"),
            unit(GENEVA, "alpine-guard", 526, 410, 4, "gate")
        ],
        convoys: [
            train("gun-train-1"),
            train("supply-train", { diesel: 60, steel: 110, concrete: 100, copper: 40, crystal: 10 }),
            train("gun-train-2")
        ],
        powerRingFinale: {
            perspective: "un",
            unSide: YOU,
            genevaSide: GENEVA,
            frontSide: FRONT,
            stationOneTag: "station-one",
            towerTags: ["ring"],
            fullLoadAtSeconds: FULL_LOAD_AT,
            clockStartsMinutesBefore: 30,
            domeOpenSeconds: 100
        },
        goals: [
            {
                id: "guns",
                type: "convoy-escort",
                title: "Bring up the railway guns",
                what: "See at least one of the two gun trains to the railhead on the spur",
                where: "From the siding outside your old wall, north over the causeway",
                why: "Nothing else reaches Station One that they can't shoot down.",
                convoyIds: GUN_TRAINS,
                minArrived: 1,
                maxLost: 1,
                approaches: ["Keep burners and tanks along the causeway", "Stop the raiders on the west road before they reach the track"],
                hint: "Trains stop at crystals. Burn the track free before the next one comes."
            },
            {
                id: "track",
                type: "clear-crystal",
                title: "Burn the crystals off the track",
                what: "Burn away every crystal on the causeway",
                where: "At the north end of the causeway",
                why: "The sleepers split, and no train gets past.",
                hidden: true,
                area: { x: CAUSEWAY.left, y: NORTH_PATCH.ty - 8, width: 12, height: 17 },
                approaches: ["Send the Crystal Burners down from the spur", "Build an Armoured Harvester and cart them off"],
                hint: "Pick the Crystal Burners and right-click on the crystals."
            },
            {
                id: "every-train",
                type: "convoy-escort",
                title: "Lose no train",
                what: "Bring in both gun trains and the supply train",
                where: "On the causeway",
                why: "The crews are railwaymen from Benghazi. Nobody asked them either.",
                optional: true,
                convoyIds: TRAINS,
                minArrived: 3,
                maxLost: 0
            },
            {
                id: "hospital",
                type: "hold",
                title: "Keep the hospital open",
                what: "Keep the Field Hospital beside the guns standing until four o'clock",
                where: "On the spur, between the two gun pits",
                why: "Dr. Lindqvist works there tonight, for whoever is carried in.",
                optional: true,
                area: box(SPUR, 16),
                durationSeconds: FULL_LOAD_AT,
                allowContested: true,
                mustStandTag: "spur-hospital"
            },
            {
                id: "dome",
                type: "power-ring-finale",
                perspective: "un",
                title: "Fire when the dome opens",
                what: "Put one railway shell into Station One while its dome is open",
                where: "In the rock bowl north-east of the spur",
                why: "A tower is weakest in its first minute at full load. After that nobody can switch it off.",
                targetTag: "station-one",
                approaches: ["Let a Spotter Plane circle south-west of the dome, out of reach of the flak", "Break through the gate and let your tanks watch the dome from the ground"],
                hint: "Pick a railway gun, press Shell spot and click the dome. It only fires while one of yours sees it."
            }
        ],
        events: [
            {
                id: "welcome",
                trigger: { type: "timer", atSeconds: 2 },
                actions: [
                    { type: "reveal-area", area: { x: CAUSEWAY.left - 6, y: 440, width: 30, height: 262 } },
                    { type: "reveal-area", area: box(STATION, 12) },
                    hollis("Railway guns are rolling out of the southern siding. Lay power and keep those Spotter Planes flying: the shells fly forty miles, so they need live eyes on the dome."),
                    say("Dr. Lindqvist", "My hospital is between your two gun pits, Commander. I didn't choose the place. Please don't draw fire on it.")
                ]
            },
            {
                id: "first-gun",
                trigger: { type: "timer", atSeconds: 100 },
                actions: [
                    { type: "start-convoy", convoyId: "gun-train-1" },
                    say("Railway Section", "First gun is on the causeway. Walking pace, or she jumps the rails. Nobody lights a cigarette.")
                ]
            },
            {
                id: "first-splinter",
                trigger: { type: "timer", atSeconds: 180 },
                warningSeconds: 75,
                warningSpeaker: "Forward Spotter",
                warningMessage: "Light over Station One: something went straight up. Splinter missile, and it's turning for the causeway. Keep everybody off the north end!",
                actions: [
                    ...splinter(NORTH_PATCH),
                    { type: "reveal-goal", goalId: "track" },
                    { type: "intercept", channel: "radio", speaker: "GEC Gunnery Computer Operator", text: "Sixty targets. Sixty hits. Nothing else touched." },
                    hollis("Tell that to the railway sleepers splitting apart! Get the Crystal Burners onto the dart crystal right now!")
                ]
            },
            gunInPit("gun-train-1", PITS[0], "First gun is in her pit. Put her on Hold fire, Commander, or she'll tell Geneva where we are."),
            {
                id: "west-road-raid",
                trigger: { type: "timer", atSeconds: 330 },
                warningSeconds: 75,
                warningSpeaker: "Khalid Darwish, on the Front's net",
                warningMessage: "They have brought a gun as long as a street to our shore. Nobody asked us about this one either. West road, all cars, take the railhead.",
                actions: force(FRONT, "west-raid", WEST_RAIDERS, [["wedge-raider-car", 2], ["salvaged-tank", 2], ["militia-fighter", 4]], { tx: 470, ty: 468 }, [{ tx: 420, ty: 456 }])
            },
            {
                id: "supply-leaves",
                trigger: { type: "timer", atSeconds: 400 },
                actions: [{ type: "start-convoy", convoyId: "supply-train" }, say("Railway Section", "Supply train is next: diesel, steel, and the doctor's crates. She stops if there's crystal on the rails, so look ahead of her."), hollis("Unpack the Builder in the camp before she comes in, and her steel stays up here with us. Spend it on guns for both roads.")]
            },
            {
                id: "second-splinter",
                trigger: { type: "timer", atSeconds: 600 },
                warningSeconds: 75,
                warningSpeaker: "Forward Spotter",
                warningMessage: "Another one going up. This one is falling short: middle of the causeway, I make it. They want the second gun.",
                actions: [...splinter(SOUTH_PATCH), hollis("Burners, south along the causeway. And send somebody with them: it's a long way from anyone's guns out there.")]
            },
            {
                id: "second-gun",
                trigger: { type: "timer", atSeconds: 620 },
                actions: [{ type: "start-convoy", convoyId: "gun-train-2" }, say("Railway Section", "Second gun is moving. Last train tonight, one way or the other.")]
            },
            gunInPit("gun-train-2", PITS[1], "Both guns are up. I have waited four years to say that, and now I'd rather not."),
            {
                id: "counter-battery",
                trigger: { type: "timer", atSeconds: 760 },
                warningSeconds: 90,
                warningSpeaker: "Forward Spotter",
                warningMessage: "They've found the battery. Third missile, straight for the gun pits. Get everybody out of the camp who can walk!",
                actions: [
                    { type: "splinter-strike", side: GENEVA, target: { tx: PITS[0].tx - 3, ty: PITS[0].ty } },
                    { type: "reveal-area", area: box(NORTH_GATE, 10) },
                    hollis("Engineers to the guns. She can take one of those. She can't take two.")
                ]
            },
            {
                id: "gate-attack",
                trigger: { type: "timer", atSeconds: 900 },
                warningSeconds: 90,
                warningSpeaker: "Col. Hollis",
                warningMessage: "Their gate is open, and the tanks are coming down the station road. A minute and a half. They only have to keep us busy until four.",
                actions: force(GENEVA, "gate-attack", NORTH_GATE, [["precision-tank", 3], ["casemate-destroyer", 2], ["alpine-guard", 4]], { tx: 482, ty: 460 }, [{ tx: 500, ty: 436 }])
            },
            {
                id: "radio-geneva",
                trigger: { type: "timer", atSeconds: 950 },
                actions: [say("Radio-Genève", "Five minutes to continental synchronization! Across Switzerland, Italy, and France, bands are tuning up as all twelve towers prepare to enter full-load service together.", "public")]
            },
            {
                id: "last-raid",
                trigger: { type: "timer", atSeconds: 1030 },
                warningSeconds: 75,
                warningSpeaker: "Khalid Darwish, on the Front's net",
                warningMessage: "Let them look north. We come out of the west while they stare at their tower, and nobody fires anything over our heads tonight.",
                actions: force(FRONT, "last-raid", WEST_RAIDERS, [["rocket-truck", 2], ["salvaged-tank", 3], ["recoilless-gunner", 4]], { tx: 470, ty: 468 }, [{ tx: 420, ty: 456 }])
            },
            {
                id: "young-voice",
                trigger: { type: "timer", atSeconds: 1075 },
                actions: [{ type: "intercept", channel: "radio", speaker: "Unknown young voice, on the Front's net", text: "...in place above the cooling pipes. Compass won't sit still. Tell them at home..." }]
            },
            {
                id: "sky-brightens",
                trigger: { type: "timer", atSeconds: FULL_LOAD_AT + 12 },
                actions: [say("Forward Spotter", "Every valley on the horizon just lit up brighter than noon! Hold fire. Shutters still closed.")]
            }
        ]
    };
}
