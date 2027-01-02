/**
 * UN 2, "The Concrete Belt" (CM21): crystals have cracked the wall of UN 1, the
 * harvesters are raided on the haul road, and Geneva drives in through the gate.
 * Story and lines: docs/expansion-2050/campaign-scripts-1950-first-war.md.
 *
 * The map is 256 x 256 tiles. Marsa Zarqa and the player's base fill its north-east
 * quarter; new are the plain with the Crystal Works in the west, and the haul road
 * that comes up from the south-west through a narrow pass, Marker Six.
 *
 * Pure deterministic module: no DOM, PixiJS or Math.random.
 */

import { MapPainter, wave } from "./mapPainter.js";

const SIZE = 256;
/** Where the corner of the old map lies on the new one. */
const OLD = { x: 128, y: 0 };
const YOU = "player1";
const FRONT = "player2";
const GENEVA = "player3";
const HAULAGE = "player4";

/** The gap in the ridge that the player walled off: the column of the wall and its cracked rows. */
const WALL_X = OLD.x + 62;
const GAP = { x: WALL_X - 4, y: 56, width: 10, height: 15 };
const CRACK = { x: WALL_X - 4, y: 63, width: 9, height: 8 };
const WORKS = { tx: 112, ty: 62 };
const YARD = { tx: 117, ty: 72 };
const FURNACES = [{ tx: 100, ty: 82 }, { tx: 106, ty: 82 }];
const CAMP = { x: 95, y: 76, width: 20, height: 16 };
const MARKER_SIX = { tx: 92, ty: 146 };
const FIELD = { tx: 30, ty: 222 };
const HAUL_ROAD = [[FIELD.tx, FIELD.ty], [44, 206], [64, 188], [80, 164], [MARKER_SIX.tx, MARKER_SIX.ty], [100, 124], [110, 100], [YARD.tx, YARD.ty]];
const HAUL_WAYPOINTS = HAUL_ROAD.slice(1).map(([tx, ty]) => ({ tx, ty }));

const seaLine = (x) => 11 + 2.5 * wave(x - OLD.x, 0, 31, 13);
const ragged = (x, y) => 2.4 * wave(x, y, 37, 5);
/** The ridge of UN 1 runs on to the south, with one more way through. */
const isRidge = (x, y) => y > 120 && Math.abs(x - 191.5 - 5 * wave(0, y, 32, 23)) < 4.5 + ragged(x, y) && !(y > 196 && y < 212);
/** Two cliffs with the haul road between them. */
const isPass = (x, y) => {
    const along = (x - MARKER_SIX.tx) * 0.45 - (y - MARKER_SIX.ty) * 0.89;
    const across = (x - MARKER_SIX.tx) * 0.89 + (y - MARKER_SIX.ty) * 0.45;
    return Math.abs(along) < 11 + ragged(x, y) && Math.abs(across) > 6 && Math.abs(across) < 13 + 2 * ragged(y, x);
};
/** Middle and half width of the flat hills that break up the plains. */
const HILLS = [
    [20, 40, 7], [52, 62, 6], [86, 34, 7], [34, 128, 8], [70, 112, 5], [16, 176, 7], [120, 148, 8], [60, 226, 6], [104, 200, 9],
    [140, 176, 6], [152, 216, 9], [226, 150, 8], [216, 206, 7], [242, 232, 6], [170, 152, 6], [80, 244, 7]
];
const isHill = (x, y) => HILLS.some(([hx, hy, r]) => Math.hypot(x - hx, (y - hy) * 1.3) < r * (1 + 0.5 * wave(x, y, 34, 4)));

export function paintUn2Map() {
    return new MapPainter({ width: SIZE, height: SIZE, seed: 195002, biome: "desert", name: "Sector Four Haul Road" })
        .fill((x, y) => y < seaLine(x), "water-1")
        .fill((x, y) => y >= seaLine(x) && y < seaLine(x) + 2.5, "shore-1")
        .fill((x, y) => isRidge(x, y) || isPass(x, y) || (y > 20 && isHill(x, y)), "rock-1")
        .wearDown("rock-1")
        // The wadis that the raiders come down
        .track([[2, 150], [30, 148], [58, 142], [78, 140]], "dirt-1", 1.8)
        .track([[2, 110], [40, 104], [72, 98], [98, 110]], "dirt-1", 1.8)
        .track([[132, 122], [140, 140], [176, 202], [204, 204], [252, 190]], "dirt-1", 1.6)
        .track([[0, 90], [40, 84], [70, 76], [96, 80], [110, 78]], "road-1", 2)
        .track(HAUL_ROAD, "road-1", 2)
        .track([[YARD.tx, YARD.ty], [128, 71]], "road-1", 2)
        .track([[110, 24], [128, 24]], "dirt-1", 1.6)
        .scatter((x, y) => wave(x, y, 36, 11) > 0.35, "tree-1", 0.08)
        .pit({ id: "west-stone-pit", x: 76, y: 52, resourceType: "concrete", rampDirection: "east" })
        .pit({ id: "west-iron-pit", x: 126, y: 102, resourceType: "steel", rampDirection: "west" })
        .pit({ id: "copper-pit", x: 98, y: 50, resourceType: "copper", rampDirection: "south" })
        .herd({ id: "haul-road-goats", x: 62, y: 166 })
        .crystals({ x: 124, y: 46, radius: 5, type: "green" })
        .crystals({ x: FIELD.tx - 6, y: FIELD.ty + 8, radius: 9 })
        .finish({
            startingPositions: [{ x: OLD.x + 43, y: 58 }],
            keepClear: [WORKS, YARD, MARKER_SIX, FIELD, ...FURNACES].map(({ tx, ty }) => ({ x: tx, y: ty })),
            coast: true
        });
}

const say = (speaker, text) => ({ type: "message", channel: "command", speaker, text });
const hollis = (text) => say("Col. Hollis", text);
const vanceKerr = (text) => say("Howard Vance-Kerr", text);
const own = (type, tx, ty, count = 1) => ({ kind: "unit", type, owner: YOU, tx, ty, count });

const WEST_WADI = { tx: 62, ty: 141 };
const NORTH_WADI = { tx: 72, ty: 98 };
const TOWN_ROAD = { tx: 232, ty: 60 };
/** A band of the Front appears and goes for its target. */
const raid = (tag, from, fighters, target, via) => [
    {
        type: "spawn",
        side: FRONT,
        spawns: fighters.map(([type, count], i) => ({ kind: "unit", type, owner: FRONT, tx: from.tx, ty: from.ty + i * 2, count, tag }))
    },
    { type: "attack-move", side: FRONT, tag, target, ...(via && { via }) }
];
const convoy = (id, count) => ({
    id,
    owner: HAULAGE,
    unitType: "harvester",
    count,
    tag: id,
    waitsForEvent: true,
    spawnAtSeconds: 0,
    intervalSeconds: 7,
    spawn: FIELD,
    waypoints: HAUL_WAYPOINTS,
    arrivalRadiusTiles: 3,
    arrivalResources: { crystal: 8, copper: 8, diesel: 12, food: 8 },
    cratesPerTruck: 1,
    crateResource: "crystal"
});
const CONVOYS = ["first-convoy", "second-convoy", "third-convoy"];
/** A raid waits for its convoy: it is announced when the harvesters are well on their way. */
const ambush = (convoyId, warning, actions) => ({
    id: `${convoyId}-ambush`,
    trigger: { type: "enter-area", area: { x: FIELD.tx + 6, y: 200, width: 16, height: 14 }, side: HAULAGE, tag: convoyId },
    delayAfterWarning: true,
    warningSeconds: 60,
    ...warning,
    actions
});
const nextConvoy = (after, id, warningMessage) => ({
    id: `${id}-leaves`,
    trigger: { type: "convoy", convoyId: after, stage: "over" },
    delayAfterWarning: true,
    warningSeconds: 75,
    warningSpeaker: "Col. Hollis",
    warningMessage,
    actions: [{ type: "start-convoy", convoyId: id }]
});

export function buildUn2(campaign, meta) {
    return {
        id: meta.id,
        campaignId: campaign.id,
        era: "1950",
        faction: campaign.faction,
        missionNumber: meta.missionNumber,
        title: meta.title,
        autosaveOnGoal: true,
        confirmBeforeFinish: true,
        allowSaveAnytime: true,
        introduces: [...meta.introduces],
        hint: "Mend the wall with what you have, and send the Line Tanks down to Marker Six before the first harvesters get there.",
        briefing: {
            title: meta.title,
            location: meta.location,
            date: meta.date,
            speaker: meta.speaker,
            summary: meta.summary,
            paragraphs: [
                "Winter rains woke the stone, Commander. Your wall cracked from underneath: fresh wet concrete lifts right up on the blue spines. Crystal Burners will scorch the creep before it splits the footings.",
                "Meanwhile raiders in flat wedge cars hit our harvesters every dusk, from the south-west wadis. Three convoys have to get through to the new Crystal Works. You have Line Tanks off the railhead for that.",
                "Howard Vance-Kerr: New York signed with Geneva this morning. Dr. Senn's people will burn the surplus crystal down to harmless ash. It is all covered by contract.",
                "I don't like letting outsiders behind the wire. Our own engineers don't know how the crystal grows, though. Keep the convoys rolling and patch the belt."
            ]
        },
        players: [
            { id: YOU, faction: "factionA", type: "human", isHuman: true, team: "1", colorIndex: 0, startIndex: 0 },
            { id: FRONT, faction: "factionB", type: "script", isHuman: false, team: "2", colorIndex: 1 },
            { id: GENEVA, faction: "factionC", type: "script", isHuman: false, team: "1", colorIndex: 2 },
            { id: HAULAGE, faction: "factionA", type: "script", isHuman: false, team: "1", colorIndex: 4 }
        ],
        map: {
            size: SIZE,
            seed: meta.seed,
            biome: meta.biome,
            startingTier: 2,
            startingResources: { food: 45, concrete: 45, steel: 45, diesel: 40, copper: 15, "dirty-energy": 12, "clean-energy": 2 }
        },
        // The towns of the old map come along; nobody lives on the haul road
        towns: [],
        grow: { direction: meta.growDirection, seed: meta.seed, biome: meta.biome },
        baseDamage: {
            cause: "Crystals grew under the wall and lifted it out of the ground",
            seed: meta.seed,
            destroyed: [{ area: { x: 62, y: 65, width: 1, height: 3 }, types: ["blast-wall", "pillbox"], reason: "Lifted off its footing by blue crystals" }],
            damaged: [{ area: { x: 62, y: 61, width: 1, height: 8 }, types: ["blast-wall", "pillbox"], healthShare: 0.4, reason: "Cracked from underneath" }]
        },
        spawns: [
            { kind: "building", type: "ore-works", owner: HAULAGE, ...WORKS, tag: "works" },
            { ...own("builder", 168, 54), ifNoHeadquarters: true },
            own("crystal-burner", 181, 64, 2),
            own("field-engineer", 179, 62),
            own("containment-rifleman", 180, 67, 4),
            own("line-tank", 134, 74, 3),
            own("patrol-car", 134, 69, 2),
            own("supply-truck", 131, 70),
            own("mobile-mine", 138, 66, 2),
            own("mine-truck", 138, 62)
        ],
        convoys: [
            ...CONVOYS.map((id) => convoy(id, 2)),
            {
                id: "furnaces",
                owner: GENEVA,
                unitType: "smokeless-furnace-lowloader",
                count: 2,
                tag: "lowloader",
                paintVariant: "un-band",
                waitsForEvent: true,
                spawnAtSeconds: 6,
                intervalSeconds: 6,
                spawn: { tx: 4, ty: 90 },
                waypoints: [{ tx: 40, ty: 84 }, { tx: 70, ty: 77 }, { tx: 98, ty: 80 }],
                arrivalRadiusTiles: 4,
                cratesPerTruck: 0
            }
        ],
        goals: [
            {
                id: "crystals",
                type: "clear-crystal",
                title: "Burn the crystals off the wall",
                what: "Burn away every crystal at the cracked wall",
                where: "At the south end of your wall, in the gap in the ridge",
                why: "Fresh concrete lifts right up on the blue spines.",
                hidden: true,
                area: CRACK,
                approaches: ["Send the Crystal Burners to scorch them", "Build an Armoured Harvester and cart them off"],
                hint: "Pick the Crystal Burners and right-click on the crystals. They go on until none is left near."
            },
            {
                id: "belt",
                type: "seal",
                title: "Mend the belt",
                what: "Close the gap in the ridge again, all of it",
                where: "Across the gap, where your old wall stands",
                why: "Who walks through that hole breathes the blue dust.",
                area: GAP,
                approaches: ["Put new Concrete Blast Wall where the old pieces stood", "Fill the hole with a Pillbox: it closes the tiles too"],
                hint: "Burn the crystals first, then build on the same tiles."
            },
            {
                id: "convoys",
                type: "convoy-escort",
                title: "Bring the harvesters in",
                what: "See at least four of the six Armoured Harvesters to the Crystal Works",
                where: "From the crystal field in the south-west, through the pass at Marker Six, to the Works",
                why: "Raiders hit this road every dusk.",
                convoyIds: CONVOYS,
                minArrived: 4,
                maxLost: 2,
                approaches: ["Hold the pass at Marker Six", "Meet the harvesters at the field and drive along"],
                hint: "The raiders come down the wadis from the west. Be at Marker Six before the harvesters are."
            },
            {
                id: "every-harvester",
                type: "convoy-escort",
                title: "Lose no harvester",
                what: "Bring all six harvesters in",
                where: "On the haul road",
                why: "Each crate that the raiders take is a day's ration for the relief zone.",
                optional: true,
                convoyIds: CONVOYS,
                minArrived: 6,
                maxLost: 0
            },
            {
                id: "radar",
                type: "capture",
                title: "Build a Radar Station",
                what: "Build a Radar Station",
                where: "Anywhere in your base",
                why: "The signals section wants to hear the raiders before you see them.",
                optional: true,
                targetType: "radar-station",
                targetSide: YOU
            },
            {
                id: "furnace-column",
                type: "convoy-escort",
                title: "Let Geneva's column through",
                what: "See both sealed furnaces to the clean-up camp",
                where: "On the west road, and then to the camp south-west of the Works",
                why: "New York signed for it, and our own engineers don't know how the crystal grows.",
                hidden: true,
                convoyId: "furnaces",
                minArrived: 2,
                maxLost: 0,
                approaches: ["Ride along with the column", "Clear the west road before it comes"],
                hint: "Geneva's own tanks shoot well. Keep raiders from getting behind them."
            },
            {
                id: "furnaces-burn",
                type: "hold",
                title: "Guard the furnaces",
                what: "Keep at least one furnace standing for three minutes, with your own troops in the camp",
                where: "In the clean-up camp south-west of the Works",
                why: "They need time to get hot. They say so, at least.",
                hidden: true,
                area: CAMP,
                durationSeconds: 180,
                allowContested: true,
                mustStandTag: "furnace",
                approaches: ["Dig in around the camp", "Meet the raiders out on the west road"],
                hint: "Leave a few men in the camp at all times. Nothing counts while none of yours is there."
            },
            {
                id: "both-fronts",
                type: "destroy",
                title: "Beat off the last attack",
                what: "Turn back the raiders on both sides",
                where: "At your wall in the east and at the camp in the west",
                why: "Darwish wants the whole belt to see it burn.",
                hidden: true,
                targetSide: FRONT,
                approaches: ["Split your troops between the wall and the camp", "Trust the wall, and put everything in the camp"],
                hint: "Pillboxes behind the wall hold the east with few men."
            }
        ],
        events: [
            {
                id: "wall-cracks",
                trigger: { type: "timer", atSeconds: 0 },
                actions: [
                    {
                        type: "grow-crystal",
                        tiles: [[190, 65], [190, 66], [190, 67], [189, 66], [191, 66], [191, 67], [192, 65], [192, 68], [188, 67], [193, 66]].map(([tx, ty]) => ({ tx, ty }))
                    }
                ]
            },
            {
                id: "welcome",
                trigger: { type: "timer", atSeconds: 2 },
                actions: [
                    { type: "reveal-goal", goalId: "crystals" },
                    { type: "reveal-area", area: { x: WORKS.tx - 8, y: WORKS.ty - 8, width: 24, height: 24 } },
                    hollis("Check the southern seam first: blue spikes split the apron during last night's downpour. Send the Crystal Burners ahead of your engineers."),
                    vanceKerr("Three Line Tanks and two Patrol Cars are waiting at the railhead, west of your base. They cost Washington more than your whole wall, so bring them back.")
                ]
            },
            {
                id: "crystals-gone",
                trigger: { type: "goal-done", goalId: "crystals" },
                actions: [
                    { type: "add-resources", resources: { concrete: 20, steel: 15 } },
                    hollis("That's the creep scorched. Get the concrete back in the hole before it rains again.")
                ]
            },
            {
                id: "first-raid",
                trigger: { type: "timer", atSeconds: 270 },
                warningSeconds: 75,
                warningSpeaker: "Col. Hollis",
                warningMessage: "Half a dozen rifles on the town road. Somebody has told them about the hole in your wall.",
                actions: raid("wall-raid", TOWN_ROAD, [["militia-fighter", 4], ["petrol-bomber", 1]], { tx: 172, ty: 62 })
            },
            {
                id: "first-convoy-warning",
                trigger: { type: "timer", atSeconds: 200 },
                actions: [
                    { type: "reveal-area", area: { x: MARKER_SIX.tx - 14, y: MARKER_SIX.ty - 14, width: 28, height: 28 } },
                    hollis("First two harvesters load up in two minutes. The bad stretch is the pass at Marker Six. I'd have the tanks sitting there before they arrive.")
                ]
            },
            {
                id: "first-convoy-leaves",
                trigger: { type: "timer", atSeconds: 330 },
                actions: [{ type: "start-convoy", convoyId: "first-convoy" }, say("Haulage Section", "Two harvesters rolling, both full. We'll stay on the road, and we'd like to see your tanks on it too.")]
            },
            ambush(
                "first-convoy",
                { warningSpeaker: "Haulage Section", warningMessage: "Dust in the west wadi, a minute off Marker Six. Cars, I think, and men on foot." },
                raid("first-ambush", WEST_WADI, [["smg-raider", 3], ["wedge-raider-car", 1]], MARKER_SIX)
            ),
            {
                id: "bbc",
                trigger: { type: "convoy", convoyId: "first-convoy", stage: "over" },
                actions: [{ type: "message", channel: "public", speaker: "Edward Ashworth, BBC Overseas", text: "London confirms intensified hit-and-run raids along UN haul roads. Meanwhile, UN engineers report surprising efficiency gains after adding trace mineral catalyst to standard boiler and diesel stocks." }]
            },
            nextConvoy("first-convoy", "second-convoy", "Second pair is loading. They'll be on the road at dusk, I'm afraid. Refuel, and put some men next to those tanks."),
            ambush(
                "second-convoy",
                {
                    warningSpeaker: "Khalid Darwish, on the raiders' net",
                    warningMessage: "Heavy convoy boxed inside marker six! Drop the glare nets, pop oil smoke, strip the escort, grab the haulage crates. Three minutes before their Spotter turns!"
                },
                [
                    hollis("You heard him. That's both wadis, and the north one comes out behind you."),
                    ...raid("dusk-ambush", WEST_WADI, [["militia-fighter", 3], ["recoilless-gunner", 2]], MARKER_SIX),
                    ...raid("dusk-cars", NORTH_WADI, [["wedge-raider-car", 2], ["smg-raider", 2]], { tx: 99, ty: 126 })
                ]
            ),
            nextConvoy("second-convoy", "third-convoy", "Last pair now. After this the Works can run until spring. Darwish knows that as well as I do."),
            ambush(
                "third-convoy",
                { warningSpeaker: "Haulage Section", warningMessage: "They let us pass the first bend. Nobody on the ridge, nobody in the wadi. I don't like it. Look north of the pass." },
                raid("third-ambush", NORTH_WADI, [["recoilless-gunner", 3], ["militia-fighter", 3], ["wedge-raider-car", 2]], { tx: 103, ty: 116 })
            ),
            {
                id: "harvester-lost",
                trigger: { type: "convoy", stage: "lost" },
                actions: [say("Haulage Section", "We've lost a harvester. Crew is out on foot, the crates are in the sand. Don't let them carry those off.")]
            },
            {
                id: "radar-up",
                trigger: { type: "goal-done", goalId: "radar" },
                actions: [
                    { type: "reveal-area", area: { x: WEST_WADI.tx - 12, y: WEST_WADI.ty - 10, width: 24, height: 20 } },
                    { type: "reveal-area", area: { x: NORTH_WADI.tx - 12, y: NORTH_WADI.ty - 10, width: 24, height: 20 } },
                    { type: "add-resources", resources: { diesel: 20, steel: 20 } },
                    hollis("Scope is turning. Both wadis are on the map now, and the signals people send diesel with their compliments.")
                ]
            },
            {
                id: "pact",
                trigger: { type: "convoy", convoyId: "third-convoy", stage: "over" },
                delayAfterWarning: true,
                warningSeconds: 60,
                warningSpeaker: "Howard Vance-Kerr",
                warningMessage: "Change of plan, Commander. Geneva's column is here already, on the west road, a minute from your gate. Pale-blue bands on the turrets, so that our gunners don't shoot them by mistake.",
                actions: [
                    say("Sentry at Gate Four", "Sir, their tanks have wet pale-blue bands on the turrets, and I can barely hear their engines running. Has anyone told the people in the camp we let them in?"),
                    hollis("Just open the gate, corporal."),
                    { type: "reveal-area", area: { x: CAMP.x - 4, y: CAMP.y - 4, width: 28, height: 24 } },
                    {
                        type: "spawn",
                        side: GENEVA,
                        spawns: [{ kind: "unit", type: "precision-tank", owner: GENEVA, tx: 10, ty: 88, count: 3, tag: "column", paintVariant: "un-band" }]
                    },
                    { type: "attack-move", side: GENEVA, tag: "column", via: [{ tx: 40, ty: 84 }, { tx: 70, ty: 77 }], target: { tx: 97, ty: 88 } },
                    { type: "start-convoy", convoyId: "furnaces" },
                    { type: "add-resources", resources: { concrete: 40, steel: 40, diesel: 25, food: 15 } },
                    { type: "reveal-goal", goalId: "furnace-column" }
                ]
            },
            {
                id: "column-raid",
                trigger: { type: "convoy", convoyId: "third-convoy", stage: "over" },
                delayAfterWarning: true,
                warningSeconds: 90,
                warningSpeaker: "Col. Hollis",
                warningMessage: "Somebody else has seen that column. Two cars and some infantry, north of the west road.",
                actions: raid("column-raid", { tx: 62, ty: 90 }, [["wedge-raider-car", 2], ["recoilless-gunner", 2]], { tx: 70, ty: 77 })
            },
            {
                id: "column-in",
                trigger: { type: "goal-done", goalId: "furnace-column" },
                actions: [
                    {
                        type: "spawn",
                        side: GENEVA,
                        spawns: FURNACES.map((at) => ({ kind: "building", type: "sealed-crystal-furnace", owner: GENEVA, ...at, tag: "furnace", paintVariant: "un-band", neverSmokes: true }))
                    },
                    { type: "intercept", channel: "radio", speaker: "Geneva Column Commander", text: "Clean-up escort to Wall Command. Two raiders burned at eight hundred yards. Please log that kill as one of yours. Keeps the forms neat." },
                    vanceKerr("Their furnaces need three minutes to get hot. Stand next to them and look pleased, please. There is a photographer."),
                    { type: "reveal-goal", goalId: "furnaces-burn" }
                ]
            },
            {
                id: "last-attack",
                trigger: { type: "goal-done", goalId: "furnace-column" },
                delayAfterWarning: true,
                warningSeconds: 75,
                warningSpeaker: "Khalid Darwish, on the raiders' net",
                warningMessage: "They have brought new thieves to share the loot with the old ones. Brothers in the town, take the wall. I take the white chimneys.",
                actions: [
                    ...raid("chimney-raid", { tx: 50, ty: 100 }, [["militia-fighter", 4], ["recoilless-gunner", 3], ["gun-jeep", 2], ["wedge-raider-car", 2]], { tx: 104, ty: 86 }, [{ tx: 74, ty: 97 }]),
                    ...raid("town-raid", TOWN_ROAD, [["smg-raider", 4], ["petrol-bomber", 3]], { tx: 172, ty: 62 }),
                    { type: "reveal-goal", goalId: "both-fronts" }
                ]
            },
            {
                id: "sterile-ash",
                trigger: { type: "goal-done", goalId: "furnaces-burn" },
                actions: [
                    { type: "message", channel: "public", speaker: "Henri Delacroix, Radio-Genève", text: "Today marks a triumph of neutral science in the service of all mankind. Sealed Geneva furnaces now stand beneath the blue flag, reducing hazardous crystal to sterile ash without a single puff of black smoke." },
                    hollis("Not a puff. Two furnaces at full heat, and not one puff. You'd think they weren't burning anything at all.")
                ]
            }
        ]
    };
}
