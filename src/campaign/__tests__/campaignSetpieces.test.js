/**
 * @jest-environment node
 */

/**
 * Deterministic simulation tests for CM09 three-faction campaign set-pieces:
 * - 3-faction setups & scripted diplomacy flips (`allied` -> `hostile` + UN band removal)
 * - Convoy waypoint-route escort & ambush crate-raid triggers
 * - Act V `04:00:00`..`04:01:05` Power-Tower Ring & Station One three-witness
 *   catastrophe clock (docs/work-queue/certification.md)
 * - Broken Flag retreat-while-main-target-stands goal
 * - Smokeless Geneva sealed crystal furnace, UN-banded Geneva tanks, mid-mission
 *   radio/teletype intercepts, SaveLoad round-trip, and CM14 mission rules check
 */

import { World } from "../../ecs/World.js";
import {
    BuildingComponent,
    CombatComponent,
    HealthComponent,
    TransformComponent,
    UnitComponent
} from "../../ecs/Component.js";
import { TileMap, TERRAIN } from "../../map/TileMap.js";
import { canArtillerySpotTarget } from "../../ecs/combat/artillerySpotting.js";
import { buildStratosphericWeapon } from "../../ecs/combat/stratosphericGun.js";
import { areEnemies, areSidesAllied, areSidesEnemies } from "../../ecs/combat/targeting.js";
import { deserializeMatch, serializeMatch } from "../../core/SaveLoad.js";
import { createMatchState } from "../../game/matchState.js";
import { checkMissionRules } from "../missionRulesChecker.js";
import { loadMissionFile, spawnEntitySpec } from "../missionFile.js";
import {
    MissionRuntime,
    getStorySetpieceBuildingInfo,
    isSmokelessStoryBuilding,
    resolveMissionPlayers,
    resolvePaintVariantSpriteId,
    startCampaignMission
} from "../index.js";

const TILE = 48;

function makeWorld(size = 64, players = null) {
    const map = new TileMap({ width: size, height: size, tileSize: TILE, biome: "temperate" });
    map.terrain.fill(TERRAIN.GROUND);
    const resolvedPlayers = players || [
        { id: "player1", faction: "factionA", isHuman: true, team: "none", colorIndex: 0 },
        { id: "player2", faction: "factionB", isHuman: false, aiDifficulty: "normal", team: "none", colorIndex: 1 },
        { id: "player3", faction: "factionC", isHuman: false, aiDifficulty: "normal", team: "none", colorIndex: 2 }
    ];
    const match = createMatchState({ players: resolvedPlayers, startingCredits: 1000 });
    const world = new World({ seed: 1950 });
    world.match = match;
    world.players = resolvedPlayers;
    world.tileMap = map;
    return { world, match, tileMap: map, players: resolvedPlayers };
}

function makeBaseMission(overrides = {}) {
    return {
        id: "cm09-test",
        title: "CM09 Set-Piece Test",
        era: "1950",
        faction: "factionA",
        missionNumber: 4,
        allowNoBase: true,
        autosaveOnGoal: true,
        confirmBeforeFinish: false,
        introduces: ["power-tower"],
        briefing: {
            summary: "Test briefing for three-faction set-piece verification."
        },
        goals: [
            {
                id: "g1",
                type: "destroy",
                title: "Destroy target",
                what: "Destroy the enemy bunker",
                where: "North ridge",
                why: "Clear the pass",
                targetTag: "target-1",
                approaches: ["Armor assault through the road", "Flank around the ridge"],
                hint: "Bring artillery or heavy tanks."
            }
        ],
        ...overrides
    };
}

function spawnFinaleBoard(world, tileMap, {
    genevaSide = "player3",
    unSide = "player1",
    frontSide = "player2",
    includeSpotter = true,
    includeRailwayGun = true,
    frontOwnsSecondCooling = true
} = {}) {
    const station = spawnEntitySpec({ kind: "building", type: "station-one", owner: genevaSide, tx: 32, ty: 32, tag: "station-one" }, { world, tileMap })[0];
    const tower1 = spawnEntitySpec({ kind: "building", type: "power-tower", owner: genevaSide, tx: 26, ty: 32, tag: "tower-1" }, { world, tileMap })[0];
    const tower2 = spawnEntitySpec({ kind: "building", type: "power-tower", owner: genevaSide, tx: 38, ty: 32, tag: "tower-2" }, { world, tileMap })[0];
    const cooling1 = spawnEntitySpec({ kind: "building", type: "alpine-cooling-station", owner: frontSide, tx: 20, ty: 20, tag: "valais-cooling-1" }, { world, tileMap })[0];
    const cooling2 = spawnEntitySpec({ kind: "building", type: "alpine-cooling-station", owner: frontOwnsSecondCooling ? frontSide : genevaSide, tx: 44, ty: 20, tag: "valais-cooling-2" }, { world, tileMap })[0];
    const gun = includeRailwayGun
        ? spawnEntitySpec({ kind: "building", type: "railway-siege-gun", owner: unSide, tx: 10, ty: 32, tag: "un-railway-gun" }, { world, tileMap })[0]
        : null;
    if (gun) {
        gun.addComponent(new CombatComponent(360, 64 * TILE, 0.05, buildStratosphericWeapon()));
    }
    const spotter = includeSpotter
        ? spawnEntitySpec({ kind: "unit", type: "radio-spotter", owner: unSide, tx: 30, ty: 32, tag: "un-spotter" }, { world, tileMap })[0]
        : null;
    return { station, tower1, tower2, cooling1, cooling2, gun, spotter };
}

function makeFinaleMission(perspective, extra = {}) {
    return makeBaseMission({
        id: `act-v-${perspective}-4`,
        faction: perspective === "geneva" ? "factionC" : (perspective === "front" ? "factionB" : "factionA"),
        players: [
            { id: "player1", faction: "factionA", isHuman: perspective === "un", ...(perspective === "un" ? {} : { aiDifficulty: "normal" }) },
            { id: "player2", faction: "factionB", isHuman: perspective === "front", ...(perspective === "front" ? {} : { aiDifficulty: "normal" }) },
            { id: "player3", faction: "factionC", isHuman: perspective === "geneva", ...(perspective === "geneva" ? {} : { aiDifficulty: "normal" }) }
        ],
        powerRingFinale: {
            perspective,
            genevaSide: "player3",
            unSide: "player1",
            frontSide: "player2",
            stationOneTag: "station-one",
            towerTags: ["tower-1", "tower-2"],
            minOperationalTowers: 2,
            coolingStationTags: ["valais-cooling-1", "valais-cooling-2"],
            railwayGunTag: "un-railway-gun",
            fullLoadAtSeconds: 100,
            holdWarningAtSeconds: 85,
            valleysLightOffsetSeconds: 12,
            detonationOffsetSeconds: 65,
            domeVentDelaySeconds: 4,
            shellFlightSeconds: 5
        },
        goals: [
            {
                id: "finale",
                type: "power-ring-finale",
                perspective,
                title: `Act V ${perspective} finale`,
                what: "Complete the Station One finale objective",
                where: "Cyrenaica crater and Valais stations",
                why: "Decide the First War",
                approaches: ["Hold the chain directly", "Disrupt opposing staging forces"],
                hint: "Watch the ordered zero-hour clock and prerequisites."
            }
        ],
        ...extra
    });
}

describe("CM09 three-faction campaign set-pieces", () => {
    test("3-faction alliance under UN flag flips to three-way hostility and strips UN turret bands (Do #1, #6)", () => {
        const { world, match, tileMap } = makeWorld();
        const players = resolveMissionPlayers({
            faction: "factionA",
            players: [
                { id: "player1", faction: "factionA", isHuman: true },
                { id: "player2", faction: "factionB", isHuman: false, aiDifficulty: "normal" },
                { id: "player3", faction: "factionC", isHuman: false, aiDifficulty: "hard" }
            ]
        });
        expect(players.filter((p) => p.isHuman === false)).toHaveLength(2);

        const unSpotter = spawnEntitySpec({ kind: "unit", type: "radio-spotter", owner: "player1", tx: 10, ty: 10 }, { world, tileMap })[0];
        const unGun = spawnEntitySpec({ kind: "building", type: "railway-siege-gun", owner: "player1", tx: 4, ty: 4 }, { world, tileMap })[0];
        unGun.addComponent(new CombatComponent(360, 64 * TILE, 0.05, buildStratosphericWeapon()));
        const frontTruck = spawnEntitySpec({ kind: "unit", type: "scrap-truck", owner: "player2", tx: 14, ty: 10 }, { world, tileMap })[0];
        const gecTank = spawnEntitySpec({
            kind: "unit",
            type: "precision-tank",
            owner: "player3",
            tx: 11,
            ty: 10,
            paintVariant: "un-band"
        }, { world, tileMap })[0];
        const gecLight = spawnEntitySpec({
            kind: "unit",
            type: "oscillating-light-tank",
            owner: "player3",
            tx: 12,
            ty: 10,
            paintVariant: "un-band"
        }, { world, tileMap })[0];

        expect(resolvePaintVariantSpriteId("precision-tank", "factionC", "un-band")).toBe("n-story-gec-tank-un-band");
        expect(resolvePaintVariantSpriteId("oscillating-light-tank", "factionC", "un-band")).toBe("n-story-gec-light-tank-un-band");

        const visualsRefreshed = [];
        const mission = makeBaseMission({
            diplomacy: [
                { sideA: "player1", sideB: "player3", relation: "allied" },
                { sideA: "player1", sideB: "player2", relation: "hostile" },
                { sideA: "player2", sideB: "player3", relation: "hostile" }
            ],
            events: [
                {
                    id: "panel-4-1-expulsion",
                    trigger: { type: "timer", atSeconds: 10 },
                    actions: [
                        {
                            type: "set-diplomacy",
                            sideA: "player1",
                            sideB: "player3",
                            relation: "hostile"
                        },
                        {
                            type: "intercept",
                            channel: "teletype",
                            speaker: "UN Secretariat",
                            text: "Take the bands off."
                        }
                    ]
                }
            ]
        });

        const runtime = new MissionRuntime(loadMissionFile(mission), {
            world,
            match,
            tileMap,
            playerSide: "player1",
            onVisualChange: (e) => visualsRefreshed.push(e.id)
        });

        // Initially UNCC & GEC are allied under UN flag, sharing spotting and never shooting each other.
        expect(areSidesAllied("player1", "player3", world)).toBe(true);
        expect(areSidesEnemies("player1", "player3", world)).toBe(false);
        expect(areEnemies(unSpotter, gecTank)).toBe(false);
        expect(areEnemies(unSpotter, frontTruck)).toBe(true);
        expect(areEnemies(gecTank, frontTruck)).toBe(true);
        expect(gecTank.getComponent(UnitComponent).paintVariant).toBe("un-band");
        expect(gecLight.getComponent(UnitComponent).paintVariant).toBe("un-band");
        // Allied GEC tank spots for UNCC gun.
        unSpotter.active = false;
        expect(canArtillerySpotTarget(unGun, frontTruck, { world, tileMap, tileSize: TILE })).toBe(true);

        // Panel 4.1 triggers: three-way FFA hostility & automatic UN band removal.
        runtime.update(11);
        expect(areSidesEnemies("player1", "player3", world)).toBe(true);
        expect(areSidesEnemies("player1", "player2", world)).toBe(true);
        expect(areSidesEnemies("player2", "player3", world)).toBe(true);
        expect(gecTank.getComponent(UnitComponent).paintVariant).toBeNull();
        expect(gecLight.getComponent(UnitComponent).paintVariant).toBeNull();
        expect(visualsRefreshed).toContain(gecTank.id);
        expect(visualsRefreshed).toContain(gecLight.id);
        expect(runtime.intercepts).toHaveLength(1);
        expect(runtime.intercepts[0].text).toBe("Take the bands off.");
        // No longer allied -> GEC tank no longer spots for UNCC gun.
        expect(canArtillerySpotTarget(unGun, frontTruck, { world, tileMap, tileSize: TILE })).toBe(false);
    });

    test("convoy escort succeeds when trucks arrive and fails when too many are destroyed (Do #2)", () => {
        const s1 = makeWorld();
        const escortMission = loadMissionFile(makeBaseMission({
            convoys: [{
                id: "south-haul",
                owner: "player1",
                unitType: "cargo-truck",
                count: 2,
                spawnAtSeconds: 0,
                intervalSeconds: 1,
                spawn: { tx: 2, ty: 2 },
                waypoints: [{ tx: 6, ty: 2 }, { tx: 10, ty: 2 }],
                arrivalRadiusTiles: 1,
                cratesPerTruck: 1
            }],
            goals: [{
                id: "escort-goal",
                type: "convoy-escort",
                convoyId: "south-haul",
                minArrived: 2,
                maxLost: 0,
                title: "Escort haulage convoy",
                what: "Bring both trucks to the depot",
                where: "South road",
                why: "Keep the garrison supplied",
                approaches: ["Screen the route with tanks", "Clear roadblocks ahead"],
                hint: "Move escorts ahead of the trucks."
            }]
        }));
        const rt1 = new MissionRuntime(escortMission, { world: s1.world, match: s1.match, tileMap: s1.tileMap, playerSide: "player1" });
        for (let i = 0; i < 30; i++) {
            rt1.update(0.5);
            if (rt1.status !== "active") break;
        }
        expect(rt1.status).toBe("won");
        expect(rt1.convoyTracker.convoys[0].arrived).toBe(2);

        const s2 = makeWorld();
        const rt2 = new MissionRuntime(escortMission, { world: s2.world, match: s2.match, tileMap: s2.tileMap, playerSide: "player1" });
        rt2.update(0.5);
        const firstTruck = Array.from(s2.world.entities).find((e) => e.convoyId === "south-haul");
        firstTruck.getComponent(HealthComponent).currentHealth = 0;
        firstTruck.getComponent(HealthComponent).isDead = true;
        const res = rt2.update(0.5);
        expect(res.status).toBe("lost");
        expect(res.reason).toBe("convoy-lost");
    });

    test("convoy ambush succeeds via destroyed trucks and raided crates, fails if convoy escapes (Do #2)", () => {
        const s1 = makeWorld();
        const ambushMission = loadMissionFile(makeBaseMission({
            faction: "factionB",
            convoys: [{
                id: "crystal-run",
                owner: "player1",
                unitType: "cargo-truck",
                count: 1,
                spawnAtSeconds: 0,
                spawn: { tx: 2, ty: 2 },
                waypoints: [{ tx: 14, ty: 2 }],
                arrivalRadiusTiles: 1,
                cratesPerTruck: 2,
                crateResource: "crystal"
            }],
            goals: [{
                id: "ambush-goal",
                type: "convoy-ambush",
                convoyId: "crystal-run",
                minDestroyed: 1,
                minRaidedCrates: 2,
                title: "Raid crystal convoy",
                what: "Destroy the haulage truck and collect its crates",
                where: "Valley pass",
                why: "Deny supplies to UNCC",
                approaches: ["Set an ambush at the bend", "Intercept on the exit road"],
                hint: "Move a unit onto the dropped crates after destroying the truck."
            }]
        }));
        const rt1 = new MissionRuntime(ambushMission, { world: s1.world, match: s1.match, tileMap: s1.tileMap, playerSide: "player2" });
        rt1.update(0.5);
        const truck = Array.from(s1.world.entities).find((e) => e.convoyId === "crystal-run");
        const tx = truck.getComponent(TransformComponent).x / TILE;
        const ty = truck.getComponent(TransformComponent).y / TILE;
        truck.getComponent(HealthComponent).currentHealth = 0;
        truck.getComponent(HealthComponent).isDead = true;
        rt1.update(0.2);
        // Not done yet until crates are raided.
        expect(rt1.status).toBe("active");
        expect(rt1.convoyTracker.crates).toHaveLength(1);

        // Move a hostile Front unit onto the crate location.
        spawnEntitySpec({ kind: "unit", type: "scrap-truck", owner: "player2", tx: Math.floor(tx), ty: Math.floor(ty) }, { world: s1.world, tileMap: s1.tileMap });
        rt1.update(0.2);
        expect(rt1.status).toBe("won");
        expect(rt1.convoyTracker.convoys[0].raidedCrates).toBe(2);

        // Second run: let the convoy escape untouched -> mission fails.
        const s2 = makeWorld();
        const rt2 = new MissionRuntime(ambushMission, { world: s2.world, match: s2.match, tileMap: s2.tileMap, playerSide: "player2" });
        for (let i = 0; i < 40; i++) {
            rt2.update(0.5);
            if (rt2.status !== "active") break;
        }
        expect(rt2.status).toBe("lost");
        expect(rt2.endReason).toBe("convoy-escaped");
    });

    test("Act V Geneva perspective: fails on early tower loss, warns only Geneva, locks victory at 04:00:00 (Do #3, #4)", () => {
        // Early loss before 04:00:00 fails Geneva.
        const failScene = makeWorld();
        const failBoard = spawnFinaleBoard(failScene.world, failScene.tileMap);
        const failRt = new MissionRuntime(loadMissionFile(makeFinaleMission("geneva")), {
            world: failScene.world,
            match: failScene.match,
            tileMap: failScene.tileMap,
            playerSide: "player3"
        });
        failRt.update(20);
        expect(failRt.status).toBe("active");
        failBoard.tower1.active = false;
        const failRes = failRt.update(1);
        expect(failRes.status).toBe("lost");
        expect(failRes.reason).toBe("power-towers-lost");

        // Full run: hold warning -> override -> victory locked at 04:00:00 even after 04:01:05+ catastrophe.
        const winScene = makeWorld();
        const board = spawnFinaleBoard(winScene.world, winScene.tileMap);
        const rt = new MissionRuntime(loadMissionFile(makeFinaleMission("geneva")), {
            world: winScene.world,
            match: winScene.match,
            tileMap: winScene.tileMap,
            playerSide: "player3",
            requireFinishChoice: true
        });
        // Update confirmBeforeFinish so awaiting-finish keeps stepping catastrophe clock.
        rt.mission.confirmBeforeFinish = true;
        rt.update(90);
        expect(rt.powerRingFinale.ringLoadHoldActive).toBe(true);
        expect(rt.powerRingFinale.ringLoadWarningShown).toBe(true);
        expect(rt.intercepts.some((m) => m.text === "RING LOAD ABOVE LIMIT" && m.channel === "printer")).toBe(true);
        expect(rt.powerRingFinale.fullLoadReached).toBe(false);

        // Still held until override.
        rt.update(20);
        expect(rt.powerRingFinale.fullLoadReached).toBe(false);
        expect(rt.overrideRingLoadHold()).toBe(true);
        rt.update(16);
        expect(rt.powerRingFinale.fullLoadReached).toBe(true);
        expect(rt.powerRingFinale.genevaObjectiveResolved).toBe(true);
        expect(rt.awaitingFinishChoice).toBe(true);

        // Advance through 04:00:12 -> 04:01:05 -> dome open -> railway breach while player looks after base.
        rt.lookAfterBaseFirst();
        for (let i = 0; i < 85; i++) rt.update(1);
        expect(rt.powerRingFinale.eventStream.map((e) => e.beat)).toEqual([
            "geneva-full-load",
            "valleys-light-up",
            "valais-cooling-detonated",
            "station-one-dome-open",
            "station-one-core-breached"
        ]);
        expect(rt.powerRingFinale.coreFlashCount).toBe(1);
        expect(board.station.getComponent(BuildingComponent).setpieceAnimation).toBe("wreck");
        expect(rt.powerRingFinale.genevaObjectiveResolved).toBe(true);
        // Victory cannot be reversed.
        expect(rt.finishNow().status).toBe("won");
    });

    test("Act V Front perspective: hides Geneva warning and requires BOTH Valais cooling stations before 04:01:05 (Do #4)", () => {
        const scene = makeWorld();
        const board = spawnFinaleBoard(scene.world, scene.tileMap, { frontOwnsSecondCooling: false });
        const rt = new MissionRuntime(loadMissionFile(makeFinaleMission("front")), {
            world: scene.world,
            match: scene.match,
            tileMap: scene.tileMap,
            playerSide: "player2"
        });
        for (let i = 0; i < 166; i++) rt.update(1);
        expect(rt.powerRingFinale.ringLoadWarningShown).toBe(false);
        expect(rt.intercepts.some((m) => m.text === "RING LOAD ABOVE LIMIT")).toBe(false);
        expect(rt.powerRingFinale.fullLoadReached).toBe(true);
        expect(rt.powerRingFinale.valleysLit).toBe(true);

        // Missing second cooling station prevents detonation!
        expect(rt.detonateCoolingCharges()).toEqual({
            ok: false,
            reason: "missing-cooling-station",
            heldByFront: 1
        });
        expect(rt.status).toBe("active");

        // Restore Front control of the second cooling station -> detonation succeeds and wins Front!
        board.cooling2.getComponent(BuildingComponent).playerId = "player2";
        board.cooling2.getComponent(BuildingComponent).faction = "factionB";
        expect(rt.detonateCoolingCharges().ok).toBe(true);
        expect(board.cooling1.getComponent(BuildingComponent).setpieceAnimation).toBe("wreck");
        expect(board.cooling2.getComponent(BuildingComponent).setpieceAnimation).toBe("wreck");
        rt.update(0.1);
        expect(rt.status).toBe("won");
        expect(rt.powerRingFinale.frontObjectiveResolved).toBe(true);
    });

    test("Act V UN perspective: rejects early closed-dome shots & blind shots; matches ordered stream & SaveLoad (Do #4)", () => {
        const scene = makeWorld();
        spawnFinaleBoard(scene.world, scene.tileMap, { includeSpotter: false });
        const rt = new MissionRuntime(loadMissionFile(makeFinaleMission("un")), {
            world: scene.world,
            match: scene.match,
            tileMap: scene.tileMap,
            playerSide: "player1"
        });
        for (let i = 0; i < 113; i++) rt.update(1);
        expect(rt.powerRingFinale.ringLoadWarningShown).toBe(false);
        expect(rt.powerRingFinale.valleysLit).toBe(true);
        expect(rt.powerRingFinale.domeOpen).toBe(false);

        // Early shot at 04:00:12 while shutters are closed is rejected!
        expect(rt.fireRailwayGunOnStationOne()).toEqual({ ok: false, reason: "dome-closed" });
        expect(rt.powerRingFinale.earlyRailwayShotsRejected).toBe(1);
        expect(rt.status).toBe("active");

        // Advance past 04:01:05 detonation + dome opening.
        for (let i = 0; i < 60; i++) rt.update(1);
        expect(rt.powerRingFinale.domeOpen).toBe(true);
        expect(rt.intercepts.some((m) => m.text === "The dome is opening. Mark!")).toBe(true);

        // Firing without a live UN spotter on Station One is rejected!
        expect(rt.fireRailwayGunOnStationOne()).toEqual({ ok: false, reason: "missing-spotter" });

        // Round-trip through SaveLoad mid-sequence.
        const rawSave = serializeMatch({
            world: scene.world,
            match: scene.match,
            tileMap: scene.tileMap,
            meta: { missionRuntime: rt.toJSON() }
        });
        const loaded = deserializeMatch(rawSave, { world: new World({ seed: 1950 }) });
        loaded.world.tileMap = loaded.tileMap;
        loaded.world.match = loaded.match;
        const rt2 = new MissionRuntime(loadMissionFile(makeFinaleMission("un")), {
            world: loaded.world,
            match: loaded.match,
            tileMap: loaded.tileMap,
            playerSide: "player1"
        });
        rt2.loadFromJSON(loaded.meta.missionRuntime);
        expect(rt2.powerRingFinale.earlyRailwayShotsRejected).toBe(1);
        expect(rt2.powerRingFinale.domeOpen).toBe(true);

        // Bring a live spotter into sight of Station One and fire -> core flashes once and UN wins!
        spawnEntitySpec({ kind: "unit", type: "radio-spotter", owner: "player1", tx: 30, ty: 32 }, { world: loaded.world, tileMap: loaded.tileMap });
        expect(rt2.fireRailwayGunOnStationOne().ok).toBe(true);
        for (let i = 0; i < 14; i++) rt2.update(1); // the shell flies for 5 s, and the flash is seen for 7
        expect(rt2.status).toBe("won");
        expect(rt2.powerRingFinale.coreFlashCount).toBe(1);
        expect(rt2.powerRingFinale.eventStream.map((e) => e.beat)).toEqual([
            "geneva-full-load",
            "valleys-light-up",
            "valais-cooling-detonated",
            "station-one-dome-open",
            "station-one-core-breached"
        ]);
    });

    test("Broken Flag retreat succeeds while main target stands and fails if lost early (Do #5)", () => {
        const mission = loadMissionFile(makeBaseMission({
            id: "broken-flag",
            goals: [{
                id: "retreat-home",
                type: "bring",
                title: "Pull back while depot stands",
                what: "Extract the squad to the safe zone",
                where: "West exit",
                why: "Keep the command post intact",
                area: { x: 2, y: 2, width: 4, height: 4 },
                targetTag: "squad-1",
                mustStandTag: "main-target",
                count: 1,
                approaches: ["Smoke the road and pull back", "Hold the flank then withdraw"],
                hint: "Keep the depot standing until your squad clears the map."
            }]
        }));

        const s1 = makeWorld();
        spawnEntitySpec({ kind: "building", type: "station-one", owner: "player3", tx: 20, ty: 20, tag: "main-target" }, { world: s1.world, tileMap: s1.tileMap });
        spawnEntitySpec({ kind: "unit", type: "radio-spotter", owner: "player1", tx: 3, ty: 3, tag: "squad-1" }, { world: s1.world, tileMap: s1.tileMap });
        const rt1 = new MissionRuntime(mission, { world: s1.world, match: s1.match, tileMap: s1.tileMap, playerSide: "player1" });
        expect(rt1.update(0.5).status).toBe("won");

        const s2 = makeWorld();
        const target2 = spawnEntitySpec({ kind: "building", type: "station-one", owner: "player3", tx: 20, ty: 20, tag: "main-target" }, { world: s2.world, tileMap: s2.tileMap })[0];
        spawnEntitySpec({ kind: "unit", type: "radio-spotter", owner: "player1", tx: 14, ty: 14, tag: "squad-1" }, { world: s2.world, tileMap: s2.tileMap });
        const rt2 = new MissionRuntime(mission, { world: s2.world, match: s2.match, tileMap: s2.tileMap, playerSide: "player1" });
        expect(rt2.update(0.5).status).toBe("active");
        target2.getComponent(HealthComponent).currentHealth = 0;
        target2.getComponent(HealthComponent).isDead = true;
        const failed = rt2.update(0.5);
        expect(failed.status).toBe("lost");
        expect(failed.reason).toBe("must-stand-destroyed");
    });

    test("sealed crystal furnace stays smokeless and CM09 mission passes CM14 rules checker (Do #6, CM14)", () => {
        const scene = makeWorld();
        const furnace = spawnEntitySpec({
            kind: "building",
            type: "sealed-crystal-furnace",
            owner: "player3",
            tx: 16,
            ty: 16,
            healthShare: 0.25,
            tag: "furnace-1"
        }, { world: scene.world, tileMap: scene.tileMap })[0];
        expect(isSmokelessStoryBuilding("sealed-crystal-furnace")).toBe(true);
        expect(getStorySetpieceBuildingInfo("sealed-crystal-furnace").spriteId).toBe("n-story-smokeless-furnace-pad");
        expect(furnace.getComponent(BuildingComponent).neverSmokes).toBe(true);

        const mission = makeFinaleMission("geneva", {
            spawns: [
                { kind: "building", type: "station-one", owner: "player3", tx: 32, ty: 32, tag: "station-one" },
                { kind: "building", type: "power-tower", owner: "player3", tx: 26, ty: 32, tag: "tower-1" },
                { kind: "building", type: "power-tower", owner: "player3", tx: 38, ty: 32, tag: "tower-2" },
                { kind: "building", type: "sealed-crystal-furnace", owner: "player3", tx: 22, ty: 24, tag: "furnace-1" }
            ],
            events: [
                {
                    id: "warn-intercept",
                    trigger: { type: "timer", atSeconds: 30 },
                    actions: [
                        { type: "intercept", channel: "radio", speaker: "Alpine Post", text: "Convoy spotted on the north road." }
                    ]
                }
            ]
        });
        const checked = checkMissionRules(mission, { playerSide: "player3" });
        expect(checked.valid).toBe(true);
        expect(checked.violations).toEqual([]);

        const launched = startCampaignMission({
            mission,
            world: scene.world,
            match: scene.match,
            tileMap: scene.tileMap,
            playerSide: "player3"
        });
        expect(launched.players).toHaveLength(3);
        expect(launched.runtime.powerRingFinale.perspective).toBe("geneva");
    });
});
