/**
 * UN 1, "Marsa Zarqa Perimeter" (CM20): a wall across a ridge, three families to
 * bring out through it, and the harbour's own men who want their boats back.
 * Story and lines: docs/expansion-2050/campaign-scripts-1950-first-war.md.
 *
 * The map is 128 x 128 tiles. A limestone ridge runs from the sea in the north to
 * the south edge: the player lands west of it, the town and the crater lie east.
 * The road goes through the wide gap; a dry wadi far to the south is the back way.
 *
 * Pure deterministic module: no DOM, PixiJS or Math.random.
 */

import { MapPainter, wave } from "./mapPainter.js";

const SIZE = 128;
const YOU = "player1";
const HARBOUR = "player2";

const START = { x: 43, y: 58 };
const TOWN = { tx: 98, ty: 34 };
const CAMP = { tx: 41, ty: 41 };
const ROAD_GAP = { top: 58, bottom: 68 };
const WADI = { top: 106, bottom: 109 };
/** The column that the wall runs down, and the rows that stay open for the families. */
const WALL_X = 62;
const LANE = { x: 58, y: 62, width: 10, height: 3 };

const seaLine = (x) => 11 + 2.5 * wave(x, 0, 31, 13);
const ridgeMiddle = (y) => 63.5 + 1.5 * wave(0, y, 32, 17);
const ridgeHalf = (y) => 4 + 1.5 * wave(0, y, 33, 9);
/** Steps in and out of its walls, so that the ridge doesn't look cut with a ruler. */
const ragged = (x, y) => 2.4 * wave(x, y, 37, 5);
const isRidge = (x, y) => (Math.abs(x - ridgeMiddle(y)) < ridgeHalf(y) + ragged(x, y) || Math.abs(x - WALL_X - 0.5) < 3)
    && !(y >= ROAD_GAP.top && y <= ROAD_GAP.bottom)
    && !(y >= WADI.top && y <= WADI.bottom);
/** Flat hills that only break up the plain: middle and half width. */
const HILLS = [[17, 40, 4], [80, 74, 5], [114, 58, 5], [20, 99, 6], [84, 101, 4], [40, 114, 5], [78, 50, 3], [112, 112, 6]];
const isHill = (x, y) => HILLS.some(([hx, hy, r]) => Math.hypot(x - hx, (y - hy) * 1.3) < r * (1 + 0.5 * wave(x, y, 34, 4)));
const CRATER = { x: 104, y: 86, radius: 9 };
/** The crater's rim is broken in the west and the north. */
const isCraterRim = (x, y) => {
    const away = Math.hypot(x - CRATER.x, y - CRATER.y) + wave(x, y, 35, 4);
    return away > CRATER.radius && away < CRATER.radius + 3 && x > CRATER.x - 6 && y > CRATER.y - 6;
};

export function paintUn1Map() {
    const paint = new MapPainter({ width: SIZE, height: SIZE, seed: 195001, biome: "desert", name: "Marsa Zarqa" });
    return paint
        .fill((x, y) => y < seaLine(x), "water-1")
        .fill((x, y) => y >= seaLine(x) && y < seaLine(x) + 2.5, "shore-1")
        .fill((x, y) => y >= seaLine(x) && isRidge(x, y), "rock-1")
        .fill((x, y) => y > seaLine(x) + 6 && (isHill(x, y) || isCraterRim(x, y)), "rock-1")
        .wearDown("rock-1")
        .track([[0, 24], [22, 22], [46, 27], [53, 44], [57, 61]], "dirt-1", 1.6)
        .track([[4, 122], [34, 104], [60, 107.5], [72, 107], [86, 90], [92, 60], [97, 44]], "dirt-1", 1.6)
        .track([[0, 71], [24, 67], [44, 64], [57, 63], [70, 63], [84, 52], [93, 42], [97, 36]], "road-1", 2)
        .track([[44, 64], [42, 54], [41, 46]], "dirt-1", 1.6)
        .scatter((x, y) => wave(x, y, 36, 11) > 0.35 && Math.abs(x - 63.5) > 9 && Math.hypot(x - START.x, y - START.y) > 12, "tree-1", 0.09)
        .pit({ id: "stone-pit", x: 25, y: 72, resourceType: "concrete", rampDirection: "north" })
        .pit({ id: "iron-pit", x: 15, y: 49, resourceType: "steel", rampDirection: "east" })
        .herd({ id: "goats", x: 48, y: 76 })
        .herd({ id: "town-goats", x: 84, y: 30 })
        .crystals({ ...CRATER, radius: 7 })
        .finish({
            startingPositions: [START],
            // Rocks would stand in the way of a wall, a family or a tent
            keepClear: [{ x: WALL_X, y: 63 }, { x: WALL_X, y: 107 }, { x: CAMP.tx, y: CAMP.ty }, { x: TOWN.tx, y: TOWN.ty }, { x: 98, y: 20 }],
            coast: true
        });
}

const wallPiece = (ty, tag) => ({ kind: "building", type: "blast-wall", owner: YOU, tx: WALL_X, ty, tag });
const prop = (type, tx, ty, tag) => ({ kind: "building", type: `n-1950-${type}`, owner: "neutral", tx, ty, ...(tag && { tag }) });
const family = (id, name, total, tx, ty) => ({
    id,
    name,
    total,
    minSurvivors: Math.ceil(total / 2),
    start: { tx, ty },
    gate: { tx: 60, ty: 63, radius: 3 },
    reliefCamp: { tx: CAMP.tx, ty: CAMP.ty + 3, radius: 3 }
});
const hollis = (text) => ({ type: "message", channel: "command", speaker: "Col. Hollis", text });
const lindqvist = (text) => ({ type: "message", channel: "command", speaker: "Dr. Lindqvist", text });
const raiders = (wave, from, fighters) => fighters.map(([type, count], i) => (
    { kind: "unit", type, owner: HARBOUR, tx: from.tx, ty: from.ty + i * 2, count, tag: wave }
));

const COAST = { tx: 4, ty: 21 };
const SOUTH = { tx: 5, ty: 116 };
const SHINGLE = { tx: 98, ty: 17 };
const BY_THE_COAST = [{ tx: 46, ty: 27 }, { tx: 54, ty: 46 }, { tx: 57, ty: 60 }];
const BY_THE_WADI = [{ tx: 34, ty: 104 }, { tx: 76, ty: 107 }, { tx: 92, ty: 60 }];
/** Men from the harbour land or walk in, and make for their boats. */
const comeFor = (name, from, fighters, via) => [
    { type: "spawn", side: HARBOUR, spawns: raiders(name, from, fighters) },
    { type: "attack-move", side: HARBOUR, tag: name, via, target: SHINGLE }
];

export function buildUn1(campaign, meta) {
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
        hint: "Get the wall up before the first raid, put a pillbox behind it, and keep four or five riflemen at the gap.",
        briefing: {
            title: meta.title,
            location: meta.location,
            date: meta.date,
            speaker: meta.speaker,
            summary: meta.summary,
            paragraphs: [
                "Good morning, Commander. Behind that limestone ridge is a port town called Marsa Zarqa. Quiet place. Good tea. Yesterday New York drew a red ring around it, and today it's our job to pour the concrete.",
                "Unpack your Construction Crawler, seal the main ridge road, and walk the families out through the gap. Send a Liaison Officer ahead if you can spare one. They'll listen to a man with a kettle faster than a man with a bayonet.",
                "Angry locals are already poking the perimeter for their boats. Hold them off without shelling the street. Remember what we're here for."
            ]
        },
        players: [
            { id: YOU, faction: "factionA", type: "human", isHuman: true, team: "1", colorIndex: 0, startIndex: 0 },
            { id: HARBOUR, faction: "factionB", type: "script", isHuman: false, team: "2", colorIndex: 1 }
        ],
        map: {
            size: SIZE,
            seed: meta.seed,
            biome: meta.biome,
            startingResources: { food: 35, concrete: 40, steel: 35, "dirty-energy": 16 },
            startingUnits: [
                { type: "builder", tx: START.x, ty: START.y },
                { type: "mobile-mine", tx: START.x - 5, ty: START.y + 2 },
                { type: "mobile-mine", tx: START.x - 5, ty: START.y + 6 },
                { type: "mine-truck", tx: START.x - 5, ty: START.y - 2 },
                { type: "containment-rifleman", count: 4, tx: 55, ty: 60 }
            ]
        },
        towns: [{ id: "marsa-zarqa", name: "Marsa Zarqa", ...TOWN, coastal: true }],
        spawns: [
            ...[58, 59, 67, 68].map((ty) => wallPiece(ty, "first-wall")),
            { kind: "building", type: "truce-medical-tent", owner: "neutral", tx: CAMP.tx, ty: CAMP.ty - 2 },
            prop("camp-kitchen", 46, 39),
            prop("camp-water-tank", 45, 43),
            ...[[36, 37], [36, 40], [36, 43], [33, 38], [33, 41], [38, 35]].map(([tx, ty], i) => prop(`family-tent-${(i % 3) + 1}`, tx, ty)),
            ...[90, 94, 98, 102, 106].map((tx) => prop("fishing-boats", tx, Math.ceil(seaLine(tx)) + 1, "boats"))
        ],
        evacuees: [
            family("net-menders", "The net-menders' family", 5, 92, 41),
            family("bakers", "The baker's family", 5, 104, 42),
            family("fisherman", "The old fisherman's family", 4, 98, 24)
        ],
        goals: [
            {
                id: "command-post",
                type: "capture",
                title: "Unpack the Construction Crawler",
                what: "Unpack the Construction Crawler into a Sector Command Post",
                where: "On the firm ground west of the ridge, where you stand",
                why: "Without a command post nobody can pour concrete.",
                targetType: "command-post",
                targetSide: YOU,
                approaches: ["Unpack at once, where you stand", "Drive closer to the gap first, so that the wall is near"],
                hint: "Pick the crawler and press its unpack button, or double-click it."
            },
            {
                id: "wall",
                type: "seal",
                title: "Wall off the ridge road",
                what: "Close the gap in the ridge with Concrete Blast Wall and leave the road open",
                where: "Across the gap, between the pieces that the engineers left",
                why: "The cordon keeps people away from the blue crystals in the crater.",
                hidden: true,
                area: { x: 58, y: 56, width: 10, height: 15 },
                opening: LANE,
                approaches: ["Build the wall from both ends first", "Put a Pillbox in the line: it closes a tile too"],
                hint: "Every building closes the tiles that it stands on. Three rows of the road stay open for the families."
            },
            {
                id: "families",
                type: "evacuate",
                title: "Bring the three families out",
                what: "See three families safely from Marsa Zarqa to the relief camp",
                where: "From the town, through the gap in the ridge, to the tents in the north",
                why: "Fourteen children have blue flecks in their palms.",
                hidden: true,
                groupIds: ["net-menders", "bakers", "fisherman"],
                approaches: ["Keep the whole road clear with patrols", "Hold the gap, and let them wait until the shooting stops"],
                hint: "Families lie down while raiders are near. Clear the raiders and they walk on."
            },
            {
                id: "liaison",
                type: "bring",
                title: "Send a Liaison Officer",
                what: "Bring a Liaison Officer to Marsa Zarqa before the last family leaves",
                where: "In Marsa Zarqa",
                why: "Good manners don't open a locked gate, but a town remembers them.",
                optional: true,
                targetSide: YOU,
                targetType: "liaison-officer",
                area: { x: TOWN.tx - 7, y: TOWN.ty - 7, width: 14, height: 14 }
            },
            {
                id: "visit",
                type: "bring",
                title: "Sit down with the old fisherman",
                what: "Send somebody to Marsa Zarqa. A Liaison Officer is heard at once, a soldier after a long silence",
                where: "In the middle of Marsa Zarqa, by the harbour road",
                why: "He won't leave his boat for a loudspeaker.",
                hidden: true,
                area: { x: TOWN.tx - 7, y: TOWN.ty - 7, width: 14, height: 14 },
                targetSide: YOU,
                approaches: ["Build a Civil Affairs Office and send a Liaison Officer", "Send a soldier and let him wait a minute"],
                hint: "Anyone will do. Send a rifleman if you have no Liaison Officer."
            },
            {
                id: "wadi",
                type: "seal",
                title: "Close the back wadi",
                what: "Wall off the narrow wadi, or guard it",
                where: "At the south end of the ridge, where one piece of wall already stands",
                why: "The harbour men know the old goat path round the wall.",
                hidden: true,
                optional: true,
                area: { x: 58, y: 104, width: 10, height: 8 }
            },
            {
                id: "close-gate",
                type: "seal",
                title: "Close the gate",
                what: "Wall off the last three rows, across the road",
                where: "In the middle of the gap in the ridge",
                why: "Everybody is out. New York wants the ring shut before noon.",
                hidden: true,
                area: { x: 58, y: 56, width: 10, height: 15 },
                approaches: ["Close the road with Blast Wall", "Close it with a Pillbox or two, which also shoot"],
                hint: "Vance-Kerr's concrete is enough for the gate and a pillbox behind it."
            },
            {
                id: "shingle",
                type: "keep-out",
                title: "Keep raiders off the shingle",
                what: "Let no more than six harbour men get through to their boats",
                where: "The beach north of Marsa Zarqa",
                why: "Who goes back in breathes the blue dust.",
                area: { x: 86, y: 10, width: 24, height: 11 },
                targetSide: HARBOUR,
                takesTag: "boats",
                maxEntered: 6,
                until: ["last-push"],
                approaches: ["Stop them at the wall", "Keep a patrol on the beach for those who slip through"],
                hint: "Watch the coastal track in the north-west and the wadi in the south."
            },
            {
                id: "last-push",
                type: "destroy",
                title: "Hold the line",
                what: "Turn back the last raid",
                where: "At the gate and at the back wadi",
                why: "The old man was promised that somebody would keep his tea warm.",
                hidden: true,
                targetSide: HARBOUR,
                approaches: ["Let them break on the wall and the pillboxes", "Meet them in the open with patrol cars"],
                hint: "Pillboxes behind the wall, and a few riflemen at the wadi."
            },
            {
                id: "nobody-lost",
                type: "evacuate",
                title: "Lose nobody",
                what: "Bring every single person to the relief camp",
                where: "On the road from the town to the camp",
                why: "They were told that it is safe.",
                hidden: true,
                optional: true,
                maxLost: 0,
                groupIds: ["net-menders", "bakers", "fisherman"]
            }
        ],
        events: [
            {
                id: "welcome",
                trigger: { type: "timer", atSeconds: 2 },
                actions: [
                    { type: "reveal-area", area: { x: CAMP.tx - 10, y: CAMP.ty - 7, width: 20, height: 14 } },
                    { type: "reveal-area", area: { x: TOWN.tx - 11, y: TOWN.ty - 10, width: 22, height: 21 } },
                    hollis("Crawler is on firm limestone. Get the Sector Command Post down first, then string the Blast Wall north to south across the ridge gap.")
                ]
            },
            {
                id: "post-stands",
                trigger: { type: "goal-done", goalId: "command-post" },
                actions: [
                    { type: "add-resources", resources: { concrete: 45, steel: 45, food: 15 } },
                    { type: "message", channel: "command", speaker: "Howard Vance-Kerr", text: "First lorries are up the road: concrete and steel, paid by Washington. Spend it on the wall, Commander, not on the flagpole." },
                    hollis("The engineers left you four lengths of wall. Close the gap between them, but leave the road open. The families have to walk through it."),
                    { type: "reveal-goal", goalId: "wall" }
                ]
            },
            {
                id: "wall-stands",
                trigger: { type: "goal-done", goalId: "wall" },
                actions: [
                    { type: "add-resources", resources: { concrete: 15, steel: 20 } },
                    lindqvist("That will do. Get every family outside the belt before noon. My nurses have clean cots and fresh rations waiting. No exceptions."),
                    { type: "release-evacuees", groupId: "net-menders" },
                    { type: "reveal-goal", goalId: "families" },
                    { type: "reveal-goal", goalId: "nobody-lost" }
                ]
            },
            {
                id: "first-family-out",
                trigger: { type: "evacuees", groupId: "net-menders", stage: "gate" },
                actions: [
                    lindqvist("First cart is through. Check every child's knuckles at the awning. Quiet, warm tea, numbered card. Keep the lane clear for the rest."),
                    { type: "release-evacuees", groupId: "bakers" }
                ]
            },
            {
                id: "first-raid",
                trigger: { type: "timer", atSeconds: 330 },
                warningSeconds: 75,
                warningSpeaker: "Col. Hollis",
                warningMessage: "Watch the coastal track. Harbour lads have rifles, and they will be at the gap in a minute or two.",
                actions: comeFor("first-raid", COAST, [["militia-fighter", 4]], BY_THE_COAST)
            },
            {
                id: "intercept",
                trigger: { type: "timer", atSeconds: 400 },
                actions: [
                    { type: "intercept", channel: "radio", speaker: "Harbour voice", text: "... leave the concrete to the blue helmets, take the back wadi! My brother's boat is still on the shingle behind that wall ..." },
                    hollis("Back wadi? It's on none of my maps. South end of the ridge. An engineer has put up one length of wall there. Close it, or put a few men on it. I'm sending a lorry with what you need."),
                    { type: "add-resources", resources: { concrete: 30, steel: 20 } },
                    { type: "reveal-area", area: { x: 52, y: 98, width: 24, height: 18 } },
                    { type: "spawn", side: YOU, spawns: [wallPiece(WADI.top, "wadi-wall"), { kind: "unit", type: "containment-rifleman", owner: YOU, tx: 59, ty: 107, count: 2 }] },
                    { type: "reveal-goal", goalId: "wadi" }
                ]
            },
            {
                id: "bbc",
                trigger: { type: "timer", atSeconds: 470 },
                actions: [{ type: "message", channel: "public", speaker: "Edward Ashworth, BBC Overseas", text: "In Cyrenaica today, UN engineers began pouring Sector Four's concrete cordon. Relief officers report orderly movement of coastal families into temporary canvas housing funded by the United States." }]
            },
            {
                id: "wadi-raid",
                trigger: { type: "timer", atSeconds: 570 },
                warningSeconds: 90,
                warningSpeaker: "Col. Hollis",
                warningMessage: "Dust in the south. They're coming round by the wadi, and they've brought petrol bottles.",
                actions: comeFor("wadi-raid", SOUTH, [["smg-raider", 4], ["petrol-bomber", 2]], BY_THE_WADI)
            },
            {
                id: "second-family-out",
                trigger: { type: "evacuees", groupId: "bakers", stage: "gate" },
                actions: [
                    lindqvist("The bakers are through. That leaves the old fisherman. He sits on his boat crate and says that nobody asked him."),
                    hollis("Then somebody should. Send a Liaison Officer into town if you have one. Anyone else will have to sit there a good while before he says a word."),
                    { type: "reveal-goal", goalId: "visit" }
                ]
            },
            {
                id: "soldier-waits",
                trigger: { type: "goal-done", goalId: "visit" },
                unlessGoalDone: "liaison",
                delayAfterWarning: true,
                warningSeconds: 60,
                warningSpeaker: "Dr. Lindqvist",
                warningMessage: "Your man is sitting with him now. Give it a minute, and tell him to take his helmet off.",
                actions: [{ type: "release-evacuees", groupId: "fisherman" }]
            },
            {
                id: "liaison-listens",
                trigger: { type: "goal-done", goalId: "liaison" },
                actions: [
                    { type: "release-evacuees", groupId: "fisherman" },
                    { type: "message", channel: "public", speaker: "Nadia Fouad, Voice of the Free Basin", text: "A UN liaison officer sat with the elders in the dust and listened. Good manners do not open a locked gate, but Marsa Zarqa remembers who brought water and who brought rifles." }
                ]
            },
            {
                id: "everybody-out",
                trigger: { type: "goal-done", goalId: "families" },
                actions: [
                    hollis("The old fisherman just poured me a glass of tea on a boat crate. Told me to keep it till I bring them back. Let's not make him a liar."),
                    { type: "message", channel: "command", speaker: "Howard Vance-Kerr", text: "Two patrol cars and a load of concrete, signed for. New York wants that gap shut before noon. All of it." },
                    { type: "add-resources", resources: { concrete: 50, steel: 40, food: 10 } },
                    { type: "spawn", side: YOU, spawns: [{ kind: "unit", type: "patrol-car", owner: YOU, tx: 34, ty: 66, count: 2 }] },
                    { type: "reveal-goal", goalId: "close-gate" }
                ]
            },
            {
                id: "last-raid",
                trigger: { type: "goal-done", goalId: "families" },
                delayAfterWarning: true,
                warningSeconds: 120,
                warningSpeaker: "Harbour voice",
                warningMessage: "They have our mothers in tents and our boats behind a wall. Everybody, both roads, now.",
                actions: [
                    ...comeFor("last-raid", COAST, [["militia-fighter", 5], ["recoilless-gunner", 3], ["wedge-raider-car", 2]], BY_THE_COAST),
                    { type: "spawn", side: HARBOUR, spawns: raiders("last-raid-south", SOUTH, [["smg-raider", 4], ["petrol-bomber", 3]]) },
                    { type: "attack-move", side: HARBOUR, tag: "last-raid-south", via: BY_THE_WADI, target: SHINGLE },
                    { type: "reveal-goal", goalId: "last-push" }
                ]
            },
            {
                id: "family-hides",
                trigger: { type: "evacuees", stage: "hiding" },
                actions: [lindqvist("They've gone to ground, there is shooting on the road. Clear it and they'll walk on.")]
            },
            {
                id: "family-shut-out",
                trigger: { type: "evacuees", stage: "shut-out" },
                actions: [lindqvist("My family is standing in front of concrete. Open the road through the gap, please, and leave it open.")]
            },
            {
                id: "family-lost",
                trigger: { type: "evacuees", stage: "lost" },
                actions: [lindqvist("We have lost one of them on the road. I will write the name down. You will keep the others alive.")]
            }
        ]
    };
}
