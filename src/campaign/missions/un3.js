/**
 * UN 3, "Broken Flag" (CM22): Geneva has turned its guns round. The player breaks
 * through to the crater, fetches the column that is trapped there, and gives the
 * crater up. At the end one day without shots, in December of the same year.
 * Story and lines: docs/expansion-2050/campaign-scripts-1950-first-war.md.
 *
 * The map is 512 x 512 tiles. The land of UN 2 is its western middle; new is the
 * plain in the east: a second ridge with two ways through, and the crater behind it.
 *
 * Pure deterministic module: no DOM, PixiJS or Math.random.
 */

import { MapPainter, wave } from "./mapPainter.js";

const SIZE = 512;
/** Where the corner of the old map lies on the new one. */
const OLD = { x: 0, y: 128, size: 256 };
const YOU = "player1";
const FRONT = "player2";
const GENEVA = "player3";
const COLUMN = "player4";

const WALL_X = 190;
/** Everything behind the wall. */
const HOME = { x: 120, y: 150, width: 69, height: 90 };
const RAILHEAD = { tx: 158, ty: 196 };
const SADDLE = { tx: 300, ty: 212 };
const SOUTH_GAP = { top: 282, bottom: 291 };
const CRATER = { x: 398, y: 240, radius: 24 };
const AID_POST = { tx: 352, ty: 258 };
const MESA = { tx: 332, ty: 306 };
const NORTH_DEPOT = { tx: 338, ty: 188 };
const SOUTH_DEPOT = { tx: 366, ty: 306 };
const SITE_ONE = { tx: 440, ty: 196 };
const TENT = { tx: 214, ty: 190 };
const CRATER_ROAD = [[256, 188], [276, 194], [SADDLE.tx, SADDLE.ty], [322, 224], [344, 240], [366, 240], [CRATER.x - 20, 240]];

/** The coast of the old map, which swings north where the new land begins. */
const seaLine = (x) => {
    const t = Math.min(1, Math.max(0, (x - 250) / 110));
    return 139 + 2.5 * wave(x - 128, 0, 31, 13) - 96 * t * t * (3 - 2 * t) + 6 * t * wave(x, 0, 41, 21);
};
const ragged = (x, y) => 2.4 * wave(x, y, 37, 5);
const isRidge = (x, y) => Math.abs(x - SADDLE.tx - 7 * wave(0, y, 52, 29)) < 5 + 2 * wave(0, y, 53, 11) + ragged(x, y)
    && !(y >= SADDLE.ty - 7 && y <= SADDLE.ty + 7)
    && !(y >= SOUTH_GAP.top && y <= SOUTH_GAP.bottom);
/** The rim is open to the west, where the road goes in, and to the north-east, where Geneva sits. */
const isCraterRim = (x, y) => {
    const away = Math.hypot(x - CRATER.x, y - CRATER.y) + wave(x, y, 45, 7) * 2;
    const isGate = (x < CRATER.x && Math.abs(y - CRATER.y) < 7) || (x > CRATER.x && y < CRATER.y && Math.abs(x - CRATER.x + y - CRATER.y) < 10);
    return away > CRATER.radius && away < CRATER.radius + 6 && !isGate;
};
/** A flat rock with a hollow top that nobody on foot gets down from. */
const isMesa = (x, y) => {
    const away = Math.hypot(x - MESA.tx, y - MESA.ty) + wave(x, y, 46, 4) * 0.8;
    return away > 4 && away < 8;
};
/** Shelves that hide the aid post from the crater. */
const isShelf = (x, y) => Math.hypot(x - AID_POST.tx - 1, (y - AID_POST.ty) * 1.1) + ragged(x, y) * 0.6 > 10
    && Math.hypot(x - AID_POST.tx - 1, (y - AID_POST.ty) * 1.1) + ragged(x, y) * 0.6 < 13.5
    && x > AID_POST.tx - 2 && y > AID_POST.ty - 6;
/** Middle and half width of the flat hills that break up the plains. */
const HILLS = [
    [276, 232, 6], [270, 160, 7], [318, 176, 6], [326, 262, 5], [366, 206, 6], [392, 176, 8], [420, 300, 9], [470, 250, 8],
    [476, 150, 10], [340, 110, 9], [420, 96, 11], [290, 340, 8], [350, 360, 11], [440, 370, 10], [260, 420, 9], [370, 450, 12],
    [180, 430, 10], [90, 420, 9], [40, 460, 8], [490, 440, 9], [230, 490, 7]
];
const isHill = (x, y) => HILLS.some(([hx, hy, r]) => Math.hypot(x - hx, (y - hy) * 1.3) < r * (1 + 0.5 * wave(x, y, 34, 4)));
const isOld = (x, y) => x < OLD.x + OLD.size && y >= OLD.y && y < OLD.y + OLD.size;

export function paintUn3Map() {
    return new MapPainter({ width: SIZE, height: SIZE, seed: 195003, biome: "desert", name: "Crater Shelves" })
        .fill((x, y) => y < seaLine(x), "water-1")
        .fill((x, y) => y >= seaLine(x) && y < seaLine(x) + 2.5, "shore-1")
        .fill((x, y) => !isOld(x, y) && y > seaLine(x) + 5
            && (isRidge(x, y) || isCraterRim(x, y) || isMesa(x, y) || isShelf(x, y) || isHill(x, y)), "rock-1")
        .wearDown("rock-1")
        // The wadi that the Front's lorries come up
        .track([[296, 511], [276, 440], [268, 380], [280, 320], [284, 262], [284, 210]], "dirt-1", 1.8)
        .track([[284, 288], [304, 286], [330, 282], [344, 262]], "dirt-1", 1.6)
        .track([[344, 240], [338, 214], [NORTH_DEPOT.tx, NORTH_DEPOT.ty + 4]], "dirt-1", 1.6)
        .track([[356, 272], [366, 290], [SOUTH_DEPOT.tx, SOUTH_DEPOT.ty - 3]], "dirt-1", 1.6)
        .track(CRATER_ROAD, "road-1", 2)
        .track([[366, 240], [372, 212], [404, 196], [432, 200], [470, 204], [511, 206]], "road-1", 2)
        .scatter((x, y) => !isOld(x, y) && wave(x, y, 36, 11) > 0.4, "tree-1", 0.07)
        .pit({ id: "east-iron-pit", x: 262, y: 206, resourceType: "steel", rampDirection: "north" })
        .pit({ id: "saddle-stone-pit", x: 318, y: 244, resourceType: "concrete", rampDirection: "north" })
        .herd({ id: "saddle-goats", x: 268, y: 250 })
        .crystals({ ...CRATER, radius: 15 })
        .finish({
            startingPositions: [{ x: 171, y: 186 }],
            keepClear: [AID_POST, MESA, NORTH_DEPOT, SOUTH_DEPOT, SITE_ONE, TENT, SADDLE, { tx: 308, ty: 212 }].map(({ tx, ty }) => ({ x: tx, y: ty })),
            coast: true
        });
}

const say = (speaker, text, channel = "command") => ({ type: "message", channel, speaker, text });
const hollis = (text) => say("Col. Hollis", text);
const lindqvist = (text) => say("Dr. Lindqvist", text);
const unit = (owner, type, tx, ty, count = 1, tag = undefined) => ({ kind: "unit", type, owner, tx, ty, count, ...(tag && { tag }) });
const building = (owner, type, tx, ty, tag = undefined) => ({ kind: "building", type, owner, tx, ty, ...(tag && { tag }) });
/** A band appears and goes for its target. */
const force = (side, tag, from, fighters, target, via) => [
    { type: "spawn", side, spawns: fighters.map(([type, count], i) => unit(side, type, from.tx, from.ty + i * 2, count, tag)) },
    { type: "attack-move", side, tag, target, ...(via && { via }) }
];
const GATE = { tx: 176, ty: 190 };
const SOUTH_WADI = { tx: 270, ty: 372 };
const WARN = { delayAfterWarning: true };

export function buildUn3(campaign, meta) {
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
        introduces: ["breaching-tank", "recovery-tank"],
        hint: "You don't have to win the crater. Break through the Saddle, fetch the column and drive straight home.",
        briefing: {
            title: meta.title,
            location: meta.location,
            date: meta.date,
            speaker: meta.speaker,
            summary: meta.summary,
            paragraphs: [
                "Three hundred loads, Commander. Eleven tonnes a truck, driven right past my sentries with a wax stamp reading Contaminated Ash. My boys saluted every single one of them.",
                "I gave Senn until noon to leave under our flag. Instead his crews wiped the blue paint off their turrets with rags and blew our eastern gatehouse at six.",
                "Howard Vance-Kerr: New York says take the crater back today. We paid for every mile of that road!",
                "Easy to say from Manhattan. You are not winning the crater today. You are bringing our column and Dr. Lindqvist's team home alive. Open the Saddle with the Breaching Tanks, then pull every vehicle back behind Sector Four. Now you know the wall was the easy part."
            ]
        },
        players: [
            { id: YOU, faction: "factionA", type: "human", isHuman: true, team: "1", colorIndex: 0, startIndex: 0 },
            { id: FRONT, faction: "factionB", type: "script", isHuman: false, team: "2", colorIndex: 1 },
            { id: GENEVA, faction: "factionC", type: "script", isHuman: false, team: "3", colorIndex: 2 },
            { id: COLUMN, faction: "factionA", type: "script", isHuman: false, team: "1", colorIndex: 4 }
        ],
        map: {
            size: SIZE,
            seed: meta.seed,
            biome: meta.biome,
            startingTier: 3,
            startingResources: { food: 90, concrete: 100, steel: 160, diesel: 140, copper: 80, crystal: 20, "dirty-energy": 30, "clean-energy": 6 }
        },
        towns: [],
        grow: { direction: meta.growDirection, seed: meta.seed, biome: meta.biome },
        baseDamage: {
            cause: "Geneva's tanks fired on the gatehouse at six in the morning",
            seed: meta.seed,
            destroyed: [
                { area: { x: WALL_X, y: 61, width: 1, height: 5 }, types: ["blast-wall", "pillbox"], reason: "Blown open from outside" },
                { area: { x: 186, y: 58, width: 4, height: 11 }, types: ["pillbox"], count: 2, reason: "Hit before anybody knew who was shooting" }
            ],
            damaged: [{ area: { x: 184, y: 56, width: 8, height: 14 }, types: ["blast-wall", "pillbox"], healthShare: 0.5, reason: "Hit from the road" }]
        },
        spawns: [
            { ...unit(YOU, "builder", 168, 182), ifNoHeadquarters: true },
            unit(YOU, "breaching-tank", RAILHEAD.tx, RAILHEAD.ty, 2),
            unit(YOU, "line-tank", RAILHEAD.tx, RAILHEAD.ty + 3, 3),
            unit(YOU, "siege-howitzer", RAILHEAD.tx, RAILHEAD.ty + 6),
            unit(YOU, "recovery-tank", RAILHEAD.tx + 3, RAILHEAD.ty + 6),
            unit(YOU, "supply-truck", RAILHEAD.tx - 9, RAILHEAD.ty - 4, 4),
            unit(YOU, "containment-rifleman", RAILHEAD.tx + 6, RAILHEAD.ty, 6),
            // Trapped at the rim: theirs to hold until somebody comes
            unit(COLUMN, "cargo-truck", AID_POST.tx - 2, AID_POST.ty, 4, "column"),
            unit(COLUMN, "line-tank", AID_POST.tx - 4, AID_POST.ty - 3, 2, "column"),
            unit(COLUMN, "patrol-car", AID_POST.tx + 2, AID_POST.ty + 3, 2, "column"),
            unit(COLUMN, "containment-rifleman", MESA.tx - 1, MESA.ty, 4, "stranded"),
            // Geneva: the Saddle, two depots and Site One
            building(GENEVA, "autocannon-pillbox", 308, 207, "saddle"),
            building(GENEVA, "autocannon-pillbox", 308, 217, "saddle"),
            unit(GENEVA, "precision-tank", 312, 211, 2, "saddle"),
            unit(GENEVA, "recoilless-guard", 310, 214, 2, "saddle"),
            building(GENEVA, "reagent-silo", NORTH_DEPOT.tx, NORTH_DEPOT.ty, "depot"),
            unit(GENEVA, "alpine-guard", NORTH_DEPOT.tx - 1, NORTH_DEPOT.ty + 4, 3),
            building(GENEVA, "reagent-silo", SOUTH_DEPOT.tx, SOUTH_DEPOT.ty, "depot"),
            unit(GENEVA, "alpine-guard", SOUTH_DEPOT.tx - 1, SOUTH_DEPOT.ty - 4, 3),
            building(GENEVA, "assay-institute", SITE_ONE.tx, SITE_ONE.ty),
            building(GENEVA, "power-tower", SITE_ONE.tx - 10, SITE_ONE.ty + 8),
            building(GENEVA, "crystal-laboratory", SITE_ONE.tx + 8, SITE_ONE.ty + 2),
            building(GENEVA, "sealed-crystal-furnace", SITE_ONE.tx - 2, SITE_ONE.ty + 9),
            building(GENEVA, "sealed-crystal-furnace", SITE_ONE.tx + 4, SITE_ONE.ty + 9),
            building(GENEVA, "autocannon-pillbox", 420, 214),
            building(GENEVA, "autocannon-pillbox", 426, 220),
            building(GENEVA, "oerlikon-flak-post", 430, 214),
            unit(GENEVA, "precision-tank", 426, 206, 3, "garrison"),
            unit(GENEVA, "casemate-destroyer", 416, 220, 2, "garrison"),
            unit(GENEVA, "alpine-guard", 422, 218, 4, "garrison")
        ],
        goals: [
            {
                id: "reach",
                type: "bring",
                title: "Reach the column",
                what: "Bring at least four of your units to the aid post",
                where: "East, through the Saddle, in the hollow before the crater",
                why: "Dr. Lindqvist has six stretchers there, and Geneva has closed the road behind her.",
                area: { x: AID_POST.tx - 10, y: AID_POST.ty - 9, width: 20, height: 18 },
                count: 4,
                mustStandTag: "column",
                mustStandCount: 5,
                approaches: ["Break the pillboxes in the Saddle with the Breaching Tanks and the Howitzer", "Go round by the southern wadi: it is longer, and nobody guards it"],
                hint: "Keep a Supply Truck with your tanks, and let the Howitzer shoot first. The Recovery Tank mends what comes back."
            },
            {
                id: "depots",
                type: "destroy",
                title: "Blow up Geneva's two depots",
                what: "Destroy both reagent silos",
                where: "North and south of the crater road, behind the Saddle",
                why: "Without them Geneva's tanks have less to chase you with.",
                optional: true,
                targetTag: "depot",
                targetSide: GENEVA
            },
            {
                id: "airlift",
                type: "bring",
                title: "Fly the lost squad out",
                what: "Bring the four riflemen from the flat rock home by helicopter",
                where: "On the flat rock in the south, before the crater",
                why: "They climbed up there in the dark, and their rope is gone.",
                optional: true,
                hidden: true,
                targetTag: "stranded",
                count: 4,
                failsWhenTooFew: true,
                area: HOME
            },
            {
                id: "home",
                type: "bring",
                title: "Bring the column home",
                what: "Get at least five of its eight vehicles back behind the wall",
                where: "All the way west, through the hole where the gate was",
                why: "That is what you came for. The crater can stay where it is.",
                hidden: true,
                targetTag: "column",
                count: 5,
                failsWhenTooFew: true,
                area: HOME,
                approaches: ["Drive straight home, and let your tanks go last", "Hold the Saddle behind the column until it is through"],
                hint: "Send the trucks off at once. Your own tanks should be between them and Geneva."
            },
            {
                id: "gate",
                type: "destroy",
                title: "Stop whoever followed you",
                what: "Destroy Geneva's tanks that come after the column",
                where: "At the hole in your wall",
                why: "They won't stop at the gate if nobody makes them.",
                hidden: true,
                targetTag: "pursuit",
                approaches: ["Mend the wall and shoot over it", "Meet them outside, and let the Front's rockets do some of the work"],
                hint: "Geneva's guns reach further than yours. Stay behind the wall until they are close."
            },
            {
                id: "one-day",
                type: "hold",
                title: "Take Dr. Lindqvist to the white tent",
                what: "Send Dr. Lindqvist to the tent and let her talk for forty seconds",
                where: "Outside the wall, where the gate road goes east",
                why: "A priest from the Front and a chemist from Geneva are on their way there too. Nobody shoots today.",
                hidden: true,
                targetType: "un-doctor",
                area: { x: TENT.tx - 5, y: TENT.ty - 5, width: 12, height: 12 },
                durationSeconds: 40,
                allowContested: true,
                approaches: ["Let her walk out by the gate road", "Bring her in a vehicle as far as the wire"],
                hint: "Nobody can shoot while the truce lasts. Pick the doctor and send her to the tent."
            }
        ],
        events: [
            {
                id: "welcome",
                trigger: { type: "timer", atSeconds: 2 },
                actions: [
                    { type: "reveal-area", area: { x: SADDLE.tx - 8, y: SADDLE.ty - 12, width: 24, height: 24 } },
                    { type: "reveal-area", area: { x: AID_POST.tx - 10, y: AID_POST.ty - 9, width: 20, height: 18 } },
                    hollis("Eastern gate is rubble. Patch the inner flank and push east with the Breaching Tanks. Their tanks have rangefinder ears wired to a little metal box: flank them through smoke and hollows."),
                    lindqvist("Commander, we're in a hollow short of the crater. Four trucks, six stretchers, two tanks and two cars. They know where we are. We're not going anywhere by ourselves.")
                ]
            },
            {
                id: "gate-raid",
                trigger: { type: "timer", atSeconds: 240 },
                warningSeconds: 75,
                warningSpeaker: "Sentry at Gate Four",
                warningMessage: "Two tanks on the crater road, sir. Ivory turrets, no bands. A minute ago I'd have waved.",
                actions: force(GENEVA, "gate-raid", { tx: 282, ty: 200 }, [["precision-tank", 2], ["automatic-guard", 3]], GATE, [{ tx: 256, ty: 189 }])
            },
            {
                id: "lost-squad",
                trigger: { type: "timer", atSeconds: 330 },
                actions: [
                    { type: "hand-over", tag: "stranded", side: YOU },
                    { type: "spawn", side: YOU, spawns: [unit(YOU, "transport-helicopter", 150, 186)] },
                    { type: "reveal-area", area: { x: MESA.tx - 7, y: MESA.ty - 7, width: 15, height: 15 } },
                    say("Corporal Adeyemi", "Anyone on this net? Four of us, on top of a flat rock south of the road. We can see the whole show from here. We can't get down."),
                    hollis("I've put a Tandem-Rotor Helicopter on your apron, Commander. It takes six. Go round by the south: Geneva has flak at the crater."),
                    { type: "reveal-goal", goalId: "airlift" }
                ]
            },
            {
                id: "rockets",
                trigger: { type: "enter-area", area: { x: 270, y: 186, width: 24, height: 44 }, side: YOU },
                ...WARN,
                warningSeconds: 70,
                warningSpeaker: "Khalid Darwish, on the Front's net",
                warningMessage: "Let the blue helmets and the white coats chew each other up on the rim! Rocket Trucks, volley the gate road and pull back into the dunes!",
                actions: [
                    ...force(FRONT, "rockets", SOUTH_WADI, [["rocket-truck", 2], ["gun-jeep", 2]], { tx: 284, ty: 216 }, [{ tx: 280, ty: 300 }]),
                    hollis("Rocket Trucks from the south. They don't care which of you they hit.")
                ]
            },
            {
                id: "aid-post-shelled",
                trigger: { type: "timer", atSeconds: 1000 },
                unlessGoalDone: "reach",
                warningSeconds: 180,
                warningSpeaker: "Dr. Lindqvist",
                warningMessage: "They're lining up on the rim, Commander. Three minutes, I'd say. If you are coming, come now.",
                actions: force(GENEVA, "aid-post-raid", { tx: 376, ty: 244 }, [["precision-tank", 2], ["automatic-guard", 2]], AID_POST)
            },
            {
                // Nobody waits for ever: the column falls if help stays away
                id: "aid-post-falls",
                trigger: { type: "timer", atSeconds: 1320 },
                ...WARN,
                warningSeconds: 120,
                warningSpeaker: "Dr. Lindqvist",
                warningMessage: "More of them on the rim, and this time it's everybody. We can't stop that many. Two minutes, Commander, then there's no one left to fetch.",
                actions: force(GENEVA, "aid-post-storm", { tx: 376, ty: 240 }, [["precision-tank", 8], ["casemate-destroyer", 4], ["automatic-guard", 5]], AID_POST).concat(
                    // and the hollow behind it, where the trucks would hide
                    force(GENEVA, "aid-post-storm-south", { tx: 378, ty: 262 }, [["precision-tank", 6], ["automatic-guard", 5]], { tx: AID_POST.tx + 4, ty: AID_POST.ty + 16 })
                )
            },
            {
                id: "column-reached",
                trigger: { type: "goal-done", goalId: "reach" },
                actions: [
                    { type: "hand-over", tag: "column", side: YOU },
                    lindqvist("We've got the charts and six stretchers loaded. Fall back west! Their shells aren't aiming at the ground, they're landing right on our axles!"),
                    say("Howard Vance-Kerr", "You are four hundred yards from the crater! Keep going!"),
                    hollis("Ignore that. Do not try to hold the crater. Column first, tanks last, and don't stop for anything."),
                    { type: "reveal-goal", goalId: "home" }
                ]
            },
            {
                id: "counterattack",
                trigger: { type: "goal-done", goalId: "reach" },
                ...WARN,
                warningSeconds: 60,
                warningSpeaker: "Geneva Column Commander, on their own net",
                warningMessage: "Take the last of the blue bands off. Chairman says the crater is ours now. Nobody else knows what to do with it. After them.",
                actions: [
                    ...force(GENEVA, "chase", { tx: 384, ty: 238 }, [["precision-tank", 3], ["automatic-guard", 3]], { tx: 292, ty: 206 }, [{ tx: 346, ty: 244 }, { tx: 322, ty: 224 }]),
                    { type: "intercept", channel: "radio", speaker: "Geneva Test Engineer", text: "Lock at eighteen hundred metres, autoloader feeding clean. Wait. Lead tank took shrapnel to the reagent bustle! Cook-off! Log that instability threshold!" }
                ]
            },
            {
                id: "closed-behind",
                trigger: { type: "enter-area", area: { x: 308, y: 204, width: 30, height: 34 }, side: YOU, tag: "column" },
                ...WARN,
                warningSeconds: 60,
                warningSpeaker: "Khalid Darwish, on the Front's net",
                warningMessage: "They are running home with full trucks. Close the road between the Saddle and the wall, and see what falls off.",
                actions: force(FRONT, "road-block", SOUTH_WADI, [["militia-fighter", 4], ["recoilless-gunner", 2], ["wedge-raider-car", 2]], { tx: 262, ty: 192 }, [{ tx: 282, ty: 290 }])
            },
            {
                id: "pursuit",
                trigger: { type: "goal-done", goalId: "home" },
                ...WARN,
                warningSeconds: 75,
                warningSpeaker: "Col. Hollis",
                warningMessage: "They're home. Somebody put a kettle on. And somebody else look east: that dust is not ours, and there is more of it in the south.",
                actions: [
                    ...force(GENEVA, "pursuit", { tx: 276, ty: 196 }, [["precision-tank", 4], ["casemate-destroyer", 2], ["automatic-guard", 3]], GATE, [{ tx: 240, ty: 189 }]),
                    ...force(FRONT, "vultures", { tx: 268, ty: 250 }, [["rocket-truck", 2], ["militia-fighter", 4]], { tx: 218, ty: 192 }),
                    { type: "reveal-goal", goalId: "gate" }
                ]
            },
            {
                id: "withdrawn",
                trigger: { type: "goal-done", goalId: "gate" },
                actions: [
                    say("Edward Ashworth, BBC Overseas", "Reports from Benghazi speak of fierce three-way fighting across the Cyrenaica lip. Allied columns have been observed withdrawing westward behind concrete defences after Geneva refused the UN expulsion order.", "public"),
                    hollis("That's what a withdrawal looks like from London. You did it well. I only wish I'd had to ask for it less often.")
                ]
            },
            {
                id: "december",
                trigger: { type: "goal-done", goalId: "gate" },
                ...WARN,
                warningSeconds: 60,
                warningSpeaker: "Dr. Lindqvist",
                warningMessage: "Commander? It's December now. Nine months of shelling, and today everybody has agreed to one day without any. Please tell your gunners, and mine the spelling of my name.",
                actions: [
                    { type: "leave-map", side: FRONT },
                    { type: "truce" },
                    {
                        type: "spawn",
                        side: YOU,
                        spawns: [building(YOU, "field-hospital", TENT.tx, TENT.ty, "white-tent"), unit(YOU, "un-doctor", 178, 190, 1, "lindqvist")]
                    },
                    { type: "spawn", side: FRONT, spawns: [unit(FRONT, "street-speaker", 236, 200, 1, "priest"), unit(FRONT, "militia-fighter", 238, 201, 2, "priest")] },
                    { type: "spawn", side: GENEVA, spawns: [unit(GENEVA, "survey-engineer", 240, 184, 1, "chemist"), unit(GENEVA, "alpine-guard", 242, 184, 2, "chemist")] },
                    { type: "attack-move", side: FRONT, tag: "priest", target: { tx: TENT.tx + 4, ty: TENT.ty + 3 } },
                    { type: "attack-move", side: GENEVA, tag: "chemist", target: { tx: TENT.tx + 4, ty: TENT.ty - 2 } },
                    hollis("2 December 1952. One white tent between the trenches, and no guns for a day. I have walked the line myself. Take her out there, Commander."),
                    { type: "reveal-goal", goalId: "one-day" }
                ]
            },
            {
                id: "doubled",
                trigger: { type: "goal-done", goalId: "one-day" },
                actions: [
                    lindqvist("A priest from the Front laid his map on top of mine, and a young chemist from Geneva brought a powder that slows the blue sickness."),
                    lindqvist("It has doubled since forty-eight. All three maps say so. Nobody will believe me. Tomorrow morning they'll shut the tent down.")
                ]
            }
        ]
    };
}
