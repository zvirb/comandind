/**
 * @jest-environment node
 *
 * Comprehensive gate tests for GM28: Beaten in a match that goes on:
 * place, watching, helping allies, leftovers, engineer capture, command lock,
 * sight rules, SaveLoad, and ReplaySystem determinism.
 */

import fs from "node:fs";
import { Entity } from "../../ecs/Entity.js";
import { World } from "../../ecs/World.js";
import {
    BuildingComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent,
    VelocityComponent
} from "../../ecs/Component.js";
import { LinePostComponent } from "../../ecs/economy/NetworkLines.js";
import { MobileMineComponent } from "../../ecs/economy/MobileMineSystem.js";
import { HarvesterComponent } from "../../ecs/ResourceComponents.js";
import { RepairSystem } from "../../ecs/combat/RepairSystem.js";
import { sideOf } from "../../ecs/combat/targeting.js";
import { COMMAND_TYPES, CommandSystem, validateCommand } from "../../core/CommandSystem.js";
import { deserializeMatch, serializeMatch } from "../../core/SaveLoad.js";
import { ReplayRecorder, ReplayPlayer } from "../../core/ReplaySystem.js";
import { hashSimState } from "../../core/fixedPoint.js";
import { RadarContacts } from "../../fog/RadarContacts.js";
import { createMatchState, addCredits, addFactionResource, hasFactionSurrendered } from "../matchState.js";
import {
    evaluateMatchOutcome,
    getLivingAllies,
    isEmptyCapturableBuilding,
    ordinalPlace,
    retireBeatenSide,
    surrenderSide
} from "../winConditions.js";
import { NEUTRAL_FACTION } from "../../data/gameData.js";

const loadJson = (rel) => JSON.parse(fs.readFileSync(`public/assets/data/${rel}`, "utf8"));
const rulesData = loadJson("rules.json");
const buildingsData = loadJson("buildings.json");
const unitsData = loadJson("units.json");
const buildingDefs = new Map(Object.entries(buildingsData.buildings || buildingsData).map(([k, v]) => [v.id || k, v]));
const unitDefs = new Map(Object.entries(unitsData.units || unitsData).map(([k, v]) => [v.id || k, v]));

function makePlayers(specs) {
    return specs.map((s, i) => ({
        id: s.id || `player${i + 1}`,
        faction: s.faction || ["factionA", "factionB", "factionC"][i % 3],
        team: s.team ?? String(i + 1),
        colorIndex: i,
        isHuman: Boolean(s.isHuman ?? i === 0),
        type: s.isHuman ? "human" : "normal"
    }));
}

function addBuilding(world, side, buildingType, {
    faction = "factionA",
    team = null,
    x = 200,
    y = 200,
    isHq = buildingType === "hq",
    isWall = buildingType === "wall",
    isLine = false
} = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(new HealthComponent(500));
    const b = new BuildingComponent(buildingType, faction, 100, side, team);
    b.isHeadquarters = isHq;
    b.isWall = isWall;
    b.footprintWidth = 96;
    b.footprintHeight = 96;
    e.addComponent(b);
    e.addComponent(new CommandComponent());
    if (isLine) e.addComponent(new LinePostComponent({ kind: "power-line" }));
    return world.refreshEntity(e);
}

function addUnit(world, side, unitType, {
    faction = "factionA",
    team = null,
    x = 240,
    y = 240,
    isBuilder = unitType === "builder",
    isEngineer = unitType === "engineer",
    unpackedMine = false,
    harvester = false
} = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(new VelocityComponent(10, 5, 60));
    e.addComponent(new HealthComponent(150));
    const u = new UnitComponent(unitType, faction, 100, side, team);
    u.isBuilder = isBuilder;
    u.isEngineer = isEngineer;
    u.sight = 4;
    e.addComponent(u);
    const move = new MovementComponent();
    move.setTarget(x + 200, y + 200);
    e.addComponent(move);
    e.addComponent(new CommandComponent());
    if (unpackedMine) {
        const mine = new MobileMineComponent({ unitType: "mobile-mine" });
        mine.unpacked = true;
        mine.state = "unpacked";
        e.addComponent(mine);
    }
    if (harvester) {
        e.addComponent(new HarvesterComponent());
    }
    return world.refreshEntity(e);
}

function destroyHq(entity, killer = null) {
    const hp = entity.getComponent(HealthComponent);
    hp.currentHealth = 0;
    hp.isDead = true;
    if (killer) hp.killedBy = killer;
    entity.active = false;
}

describe("GM28: beaten in a match that goes on", () => {
    test("ordinalPlace formats 1st through 12th properly", () => {
        expect([1, 2, 3, 4, 8, 11, 12, 13, 21].map(ordinalPlace)).toEqual([
            "1st", "2nd", "3rd", "4th", "8th", "11th", "12th", "13th", "21st"
        ]);
    });

    test.each([3, 4, 8])("%i sides FFA: beaten first, middle, and last by destruction reports exact place, way, killer, and public notices while match continues", (count) => {
        const players = makePlayers(Array.from({ length: count }, (_, i) => ({ id: `player${i + 1}`, isHuman: i === 0 })));
        const match = createMatchState({ players });
        const world = new World();
        world.match = match;
        world.players = players;
        const knownSides = new Set();

        const hqs = new Map();
        for (let i = 0; i < count; i++) {
            const p = players[i];
            hqs.set(p.id, addBuilding(world, p.id, "hq", { faction: p.faction, team: p.team, x: 100 + i * 200, y: 100 }));
            addUnit(world, p.id, "main-tank", { faction: p.faction, team: p.team, x: 150 + i * 200, y: 150 });
        }

        // Initial check: nobody out, match continues.
        let verdict = evaluateMatchOutcome({ world, match, winCondition: "destroy-hq", players, playerId: "player1", knownSides, buildingDefs, unitDefs });
        expect(verdict.over).toBe(false);
        expect(verdict.newEliminations).toEqual([]);

        // Eliminate sides 1..count-1 one by one (player1 first, middle players, up to penultimate).
        for (let outIdx = 0; outIdx < count - 1; outIdx++) {
            const victim = players[outIdx].id;
            const killer = players[count - 1].id;
            destroyHq(hqs.get(victim), killer);
            match.lastAttackerBySide[victim] = killer;

            verdict = evaluateMatchOutcome({ world, match, winCondition: "destroy-hq", players, playerId: "player1", knownSides, buildingDefs, unitDefs });
            const expectedPlace = count - outIdx;
            expect(verdict.newEliminations).toHaveLength(1);
            const entry = verdict.newEliminations[0];
            expect(entry.side).toBe(victim);
            expect(entry.place).toBe(expectedPlace);
            expect(entry.totalSides).toBe(count);
            expect(entry.defeatedBy).toBe(killer);
            expect(entry.reason).toBe("destroy-hq");
            expect(entry.selfMessage).toContain(`${ordinalPlace(expectedPlace)} of ${count}`);
            expect(entry.publicMessage).toContain(`${ordinalPlace(expectedPlace)} of ${count}`);
            expect(entry.publicMessage).toContain(`Player ${count}`);

            if (outIdx < count - 2) {
                expect(verdict.over).toBe(false);
            } else {
                expect(verdict.over).toBe(true);
                expect(verdict.outcome).toBe("lost");
                expect(verdict.winner).toBe(killer);
                const winnerStanding = verdict.standings.find((s) => s.side === killer);
                expect(winnerStanding.place).toBe(1);
                const p1Standing = verdict.standings.find((s) => s.side === "player1");
                expect(p1Standing.place).toBe(count);
            }
        }
    });

    test.each([3, 4, 8])("%i sides FFA: surrender leaves match running for the others and retires leftovers identically", (count) => {
        const players = makePlayers(Array.from({ length: count }, (_, i) => ({ id: `player${i + 1}`, isHuman: i === 0 })));
        const match = createMatchState({ players });
        const world = new World();
        world.match = match;
        world.players = players;
        const knownSides = new Set();

        const entitiesBySide = new Map();
        for (const p of players) {
            const hq = addBuilding(world, p.id, "hq", { faction: p.faction, team: p.team, x: 200, y: 200 });
            const tank = addUnit(world, p.id, "main-tank", { faction: p.faction, team: p.team, x: 260, y: 200 });
            const pylon = addBuilding(world, p.id, "pylon", { faction: p.faction, team: p.team, x: 300, y: 200, isHq: false, isLine: true });
            const mine = addUnit(world, p.id, "mobile-mine", { faction: p.faction, team: p.team, x: 350, y: 200, unpackedMine: true });
            entitiesBySide.set(p.id, { hq, tank, pylon, mine });
        }

        // Player 1 surrenders first.
        const sur = surrenderSide("player1", { match, world, buildingDefs });
        expect(sur.ok).toBe(true);
        expect(hasFactionSurrendered(match, "player1")).toBe(true);

        const verdict = evaluateMatchOutcome({ world, match, winCondition: "destroy-buildings", players, playerId: "player1", knownSides, buildingDefs, unitDefs });
        expect(verdict.over).toBe(false);
        expect(verdict.newEliminations).toHaveLength(1);
        expect(verdict.newEliminations[0]).toMatchObject({
            side: "player1",
            place: count,
            totalSides: count,
            reason: "surrender"
        });

        // Verify leftover rules (Do #4 & #5):
        const p1 = entitiesBySide.get("player1");
        expect(p1.hq.active).toBe(true);
        expect(p1.hq.getComponent(BuildingComponent).empty).toBe(true);
        expect(p1.hq.getComponent(BuildingComponent).powered).toBe(false);
        expect(sideOf(p1.hq)).toBeNull();
        expect(isEmptyCapturableBuilding(p1.hq)).toBe(true);

        expect(p1.tank.active).toBe(true);
        expect(p1.tank.getComponent(UnitComponent).commanderless).toBe(true);
        expect(p1.tank.getComponent(UnitComponent).canMove).toBe(false);
        expect(p1.tank.getComponent(UnitComponent).canAttack).toBe(false);
        expect(p1.tank.getComponent(MovementComponent).isMoving).toBe(false);
        expect(p1.tank.getComponent(VelocityComponent).vx).toBe(0);
        expect(sideOf(p1.tank)).toBeNull();

        expect(p1.pylon.getComponent(BuildingComponent).empty).toBe(false);
        expect(p1.pylon.getComponent(BuildingComponent).faction).toBe(NEUTRAL_FACTION);
        expect(isEmptyCapturableBuilding(p1.pylon)).toBe(false);

        expect(p1.mine.getComponent(UnitComponent).faction).toBe(NEUTRAL_FACTION);
        expect(p1.mine.getComponent(MobileMineComponent).state).toBe("idle");
        expect(sideOf(p1.mine)).toBeNull();
    });

    test("engineer captures an empty building left by a beaten side", () => {
        const players = makePlayers([
            { id: "player1", faction: "factionA", team: "1", isHuman: true },
            { id: "player2", faction: "factionB", team: "2" },
            { id: "player3", faction: "factionC", team: "3" }
        ]);
        const match = createMatchState({ players });
        const world = new World();
        world.match = match;
        world.players = players;
        const cmdSys = new CommandSystem({ defaultPlayerId: "player2", enforceOwnership: true });
        const repairSys = new RepairSystem(world, { match, rules: rulesData.repair, tileSize: 48 });
        world.addSystem(repairSys);

        const p1Barracks = addBuilding(world, "player1", "barracks", { faction: "factionA", team: "1", x: 200, y: 200, isHq: false });
        addBuilding(world, "player2", "hq", { faction: "factionB", team: "2", x: 600, y: 600 });
        const p2Eng = addUnit(world, "player2", "engineer", { faction: "factionB", team: "2", x: 220, y: 200, isEngineer: true });
        addBuilding(world, "player3", "hq", { faction: "factionC", team: "3", x: 900, y: 900 });

        retireBeatenSide("player1", { match, world, buildingDefs });
        expect(isEmptyCapturableBuilding(p1Barracks)).toBe(true);

        cmdSys.enqueue(COMMAND_TYPES.CAPTURE, { entityIds: [p2Eng.id], targetId: p1Barracks.id }, { tick: 1, playerId: "player2" });
        const [res] = cmdSys.processTick(1, { world, match, buildingDefs, unitDefs });
        expect(res.ok).toBe(true);

        repairSys.update(1 / 15);
        expect(p1Barracks.getComponent(BuildingComponent).playerId).toBe("player2");
        expect(p1Barracks.getComponent(BuildingComponent).faction).toBe("factionB");
        expect(p1Barracks.getComponent(BuildingComponent).empty).toBe(false);
        expect(p1Barracks.getComponent(BuildingComponent).powered).toBe(true);
        expect(p2Eng.active).toBe(false);
    });

    test("team match with living allies: helper shares allied sight, sets marks, hands over stores, and CANNOT command anything", () => {
        const players = makePlayers([
            { id: "player1", faction: "factionA", team: "1", isHuman: true },
            { id: "player2", faction: "factionB", team: "1" },
            { id: "player3", faction: "factionC", team: "2" },
            { id: "player4", faction: "factionA", team: "2" }
        ]);
        const match = createMatchState({ players, online: true });
        addFactionResource(match, "player1", "steel", 120);
        addFactionResource(match, "player1", "concrete", 80);
        addCredits(match, "player1", 300);

        const world = new World();
        world.match = match;
        world.players = players;
        const cmdSys = new CommandSystem({ defaultPlayerId: "player1", enforceOwnership: true });

        addBuilding(world, "player1", "hq", { faction: "factionA", team: "1", x: 200, y: 200 });
        const p1Tank = addUnit(world, "player1", "main-tank", { faction: "factionA", team: "1", x: 260, y: 200 });
        addBuilding(world, "player2", "hq", { faction: "factionB", team: "1", x: 800, y: 800 });
        const p3Hq = addBuilding(world, "player3", "hq", { faction: "factionC", team: "2", x: 2200, y: 2200 });
        const p3NearAlly = addUnit(world, "player3", "rifle", { faction: "factionC", team: "2", x: 840, y: 840 });
        addBuilding(world, "player4", "hq", { faction: "factionA", team: "2", x: 2400, y: 2200 });

        // Player 1 surrenders while ally player2 lives.
        surrenderSide("player1", { match, world, buildingDefs });
        const knownSides = new Set(["player1", "player2", "player3", "player4"]);
        const verdict = evaluateMatchOutcome({ world, match, winCondition: "destroy-buildings", players, playerId: "player1", knownSides, buildingDefs, unitDefs });
        expect(verdict.over).toBe(false);
        expect(getLivingAllies(match, world, "player1")).toEqual(["player2"]);

        // Player 1 chooses to stay as a helper.
        cmdSys.enqueue(COMMAND_TYPES.POST_DEFEAT_CHOICE, { role: "helping" }, { tick: 1, playerId: "player1" });
        const [choiceRes] = cmdSys.processTick(1, { world, match, buildingDefs, unitDefs });
        expect(choiceRes.ok).toBe(true);
        expect(match.postDefeatRoles.player1).toBe("helping");

        // Every unit/building/economy command from player1 MUST be refused.
        cmdSys.enqueue(COMMAND_TYPES.MOVE, { entityIds: [p1Tank.id], x: 500, y: 500 }, { tick: 2, playerId: "player1" });
        cmdSys.enqueue(COMMAND_TYPES.ATTACK, { entityIds: [p1Tank.id], targetId: p3Hq.id }, { tick: 2, playerId: "player1" });
        cmdSys.enqueue(COMMAND_TYPES.STOP, { entityIds: [p1Tank.id] }, { tick: 2, playerId: "player1" });
        cmdSys.enqueue(COMMAND_TYPES.BUILD, { itemId: "rifle", category: "unit" }, { tick: 2, playerId: "player1" });
        cmdSys.enqueue(COMMAND_TYPES.PLACE_BUILDING, { buildingType: "power", x: 200, y: 200 }, { tick: 2, playerId: "player1" });
        const locked = cmdSys.processTick(2, { world, match, buildingDefs, unitDefs });
        expect(locked.every((r) => !r.ok && r.reason === "side_eliminated")).toBe(true);

        // Helper CAN place map marks and hand over remaining stores to living ally player2.
        const markCmd = cmdSys.enqueue(COMMAND_TYPES.SET_MAP_MARK, { x: 840, y: 840, label: "Flank" }, { tick: 3, playerId: "player1" });
        expect(validateCommand(markCmd)).toEqual({ valid: true, errors: [] });
        const handCmd = cmdSys.enqueue(COMMAND_TYPES.HAND_OVER_STORES, { toSide: "player2" }, { tick: 3, playerId: "player1" });
        expect(validateCommand(handCmd)).toEqual({ valid: true, errors: [] });
        const [markRes, handRes] = cmdSys.processTick(3, { world, match, buildingDefs, unitDefs });
        expect(markRes.ok).toBe(true);
        expect(match.mapMarks).toHaveLength(1);
        expect(handRes.ok).toBe(true);
        expect(match.resources.player1.steel).toBe(0);
        expect(match.resources.player2.steel).toBe(120);
        expect(match.resources.player2.concrete).toBe(80);
        expect(match.credits.player1).toBe(0);
        expect(match.credits.player2).toBe(300);

        // Sight rules: online helper sees ONLY what living ally player2 sees!
        const map = { width: 64, height: 64, tileSize: 48 };
        const contacts = new RadarContacts({
            world,
            faction: "player1",
            getMap: () => map,
            getViewerSides: () => getLivingAllies(match, world, "player1"),
            seeWholeMap: () => false
        });
        contacts.look();
        expect(contacts.shows(p3NearAlly)).toBe(true);
        expect(contacts.shows(p3Hq)).toBe(false);

        // Online watcher with living allies ALSO sees only allied sight.
        const onlineWatcherContacts = new RadarContacts({
            world,
            faction: "player1",
            getMap: () => map,
            getViewerSides: () => getLivingAllies(match, world, "player1"),
            seeWholeMap: () => !match.online || getLivingAllies(match, world, "player1").length === 0
        });
        onlineWatcherContacts.look();
        expect(onlineWatcherContacts.shows(p3NearAlly)).toBe(true);
        expect(onlineWatcherContacts.shows(p3Hq)).toBe(false);

        // Offline watcher against computer sees the WHOLE map!
        match.online = false;
        onlineWatcherContacts.look();
        expect(onlineWatcherContacts.shows(p3Hq)).toBe(true);
    });

    test("SaveLoad and ReplaySystem preserve post-defeat state, marks, and choices deterministically", () => {
        const players = makePlayers([
            { id: "player1", faction: "factionA", team: "1", isHuman: true },
            { id: "player2", faction: "factionB", team: "1" },
            { id: "player3", faction: "factionC", team: "2" }
        ]);
        const runScenario = () => {
            Entity.nextId = 1;
            const match = createMatchState({ players });
            addFactionResource(match, "player1", "steel", 50);
            const world = new World();
            world.match = match;
            world.players = players;
            const cmdSys = new CommandSystem({ defaultPlayerId: "player1", enforceOwnership: true });
            const recorder = new ReplayRecorder({ seed: 42, playerCount: players.length });
            const p1Hq = addBuilding(world, "player1", "hq", { faction: "factionA", team: "1", x: 100, y: 100 });
            addBuilding(world, "player2", "hq", { faction: "factionB", team: "1", x: 500, y: 500 });
            addBuilding(world, "player3", "hq", { faction: "factionC", team: "2", x: 900, y: 900 });

            const cmds = [
                cmdSys.enqueue(COMMAND_TYPES.SURRENDER, {}, { tick: 1, playerId: "player1" }),
                cmdSys.enqueue(COMMAND_TYPES.POST_DEFEAT_CHOICE, { role: "helping" }, { tick: 2, playerId: "player1" }),
                cmdSys.enqueue(COMMAND_TYPES.SET_MAP_MARK, { x: 880, y: 880, label: "Base" }, { tick: 3, playerId: "player1" }),
                cmdSys.enqueue(COMMAND_TYPES.HAND_OVER_STORES, { toSide: "player2" }, { tick: 3, playerId: "player1" })
            ];
            for (const c of cmds) recorder.recordCommand(c);

            const knownSides = new Set(["player1", "player2", "player3"]);
            for (let tick = 1; tick <= 3; tick++) {
                cmdSys.processTick(tick, { world, match, buildingDefs, unitDefs });
                world.stepFixedTick(1 / 15);
                evaluateMatchOutcome({ world, match, winCondition: "destroy-buildings", players, playerId: "player1", knownSides, buildingDefs, unitDefs });
            }
            recorder.finish({ finalTick: 3, finalHash: hashSimState(world) });
            return { world, match, cmdSys, p1Hq, replayJson: recorder.toJSON() };
        };

        const run1 = runScenario();
        expect(run1.match.eliminations.player1.place).toBe(3);
        expect(run1.match.postDefeatRoles.player1).toBe("helping");
        expect(run1.match.mapMarks).toHaveLength(1);
        expect(run1.match.resources.player2.steel).toBe(50);

        // SaveLoad round-trip check:
        const saved = serializeMatch({ world: run1.world, match: run1.match, commandSystem: run1.cmdSys, seed: 42 });
        const restoredWorld = new World();
        const { match: restoredMatch } = deserializeMatch(saved, { world: restoredWorld });
        expect(restoredMatch.eliminations.player1).toEqual(run1.match.eliminations.player1);
        expect(restoredMatch.postDefeatRoles.player1).toBe("helping");
        expect(restoredMatch.mapMarks).toHaveLength(1);
        const restoredHq = restoredWorld.getEntityById(run1.p1Hq.id);
        expect(restoredHq.getComponent(BuildingComponent).empty).toBe(true);

        // ReplayPlayer deterministic reproduction check:
        Entity.nextId = 1;
        const rMatch = createMatchState({ players });
        addFactionResource(rMatch, "player1", "steel", 50);
        const rWorld = new World();
        rWorld.match = rMatch;
        rWorld.players = players;
        addBuilding(rWorld, "player1", "hq", { faction: "factionA", team: "1", x: 100, y: 100 });
        addBuilding(rWorld, "player2", "hq", { faction: "factionB", team: "1", x: 500, y: 500 });
        addBuilding(rWorld, "player3", "hq", { faction: "factionC", team: "2", x: 900, y: 900 });
        const player = new ReplayPlayer(run1.replayJson);
        const rKnown = new Set(["player1", "player2", "player3"]);
        const replayRes = player.runToEnd({
            world: rWorld,
            match: rMatch,
            buildingDefs,
            unitDefs,
            enforceOwnership: true,
            onTick: () => {
                evaluateMatchOutcome({ world: rWorld, match: rMatch, winCondition: "destroy-buildings", players, playerId: "player1", knownSides: rKnown, buildingDefs, unitDefs });
            }
        });
        expect(replayRes.matchesExpected).toBe(true);
        expect(replayRes.desyncs).toEqual([]);
        expect(rMatch.eliminations.player1).toEqual(run1.match.eliminations.player1);
        expect(rMatch.postDefeatRoles.player1).toBe("helping");
        expect(rMatch.mapMarks).toEqual(run1.match.mapMarks);
        expect(rMatch.resources.player2.steel).toBe(50);
    });

    test("helping choice refused without living allies", () => {
        const players = makePlayers([
            { id: "player1", faction: "factionA", team: "1", isHuman: true },
            { id: "player2", faction: "factionB", team: "2" },
            { id: "player3", faction: "factionC", team: "3" }
        ]);
        const match = createMatchState({ players });
        const world = new World();
        world.match = match;
        world.players = players;
        addBuilding(world, "player1", "hq", { faction: "factionA", team: "1" });
        addBuilding(world, "player2", "hq", { faction: "factionB", team: "2" });
        addBuilding(world, "player3", "hq", { faction: "factionC", team: "3" });
        surrenderSide("player1", { match, world, buildingDefs });

        const cmdSys = new CommandSystem({ defaultPlayerId: "player1" });
        cmdSys.enqueue(COMMAND_TYPES.POST_DEFEAT_CHOICE, { role: "helping" }, { tick: 1, playerId: "player1" });
        const [res] = cmdSys.processTick(1, { world, match, buildingDefs, unitDefs });
        expect(res.ok).toBe(false);
        expect(res.reason).toBe("no_living_allies");
    });
});
