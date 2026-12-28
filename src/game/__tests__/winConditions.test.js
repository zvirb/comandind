/**
 * Unit tests for GM02 (Q24): win and lose conditions and deterministic surrender.
 */

import fs from "node:fs";
import path from "node:path";
import { COMMAND_TYPES, CommandSystem, validateCommand } from "../../core/CommandSystem.js";
import { deserializeMatch, serializeMatch } from "../../core/SaveLoad.js";
import { normalizeDefinitions } from "../../data/gameData.js";
import { BuildingComponent, HealthComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { World } from "../../ecs/World.js";
import { AIR_STATES, AircraftComponent } from "../../ecs/air/AirUnits.js";
import { createMatchState, hasFactionSurrendered } from "../matchState.js";
import {
    WIN_CONDITION_IDS,
    collectSideAssets,
    evaluateMatchOutcome,
    normalizeWinCondition,
    surrenderSide
} from "../winConditions.js";

const DATA_DIR = path.resolve(process.cwd(), "public/assets/data");
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), "utf8"));
const buildingDefs = normalizeDefinitions(readJson("buildings.json"));
const unitDefs = normalizeDefinitions(readJson("units.json"));

function addBuilding(world, faction, buildingType, { hp = 400, selling = false, buried = false } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(0, 0));
    e.addComponent(new HealthComponent(hp));
    const b = new BuildingComponent(buildingType, faction, 48, 48);
    b.selling = selling;
    b.buried = buried;
    b.isHeadquarters = buildingType === "hq";
    e.addComponent(b);
    return world.refreshEntity(e);
}

function addUnit(world, faction, unitType, { hp = 100, isBuilder = undefined, airState = null } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(0, 0));
    e.addComponent(new HealthComponent(hp));
    const u = new UnitComponent(unitType, faction);
    if (isBuilder !== undefined) u.isBuilder = isBuilder;
    e.addComponent(u);
    if (airState !== null) {
        const air = new AircraftComponent({ id: unitType });
        air.state = airState;
        e.addComponent(air);
    }
    return world.refreshEntity(e);
}

function killEntity(entity) {
    const hp = entity.getComponent(HealthComponent);
    if (hp) {
        hp.currentHealth = 0;
        hp.isDead = true;
    }
    entity.active = false;
}

describe("winConditions (GM02 / Q24)", () => {
    test("normalizes unknown win conditions to destroy-buildings", () => {
        expect(normalizeWinCondition("destroy-hq")).toBe(WIN_CONDITION_IDS.DESTROY_HQ);
        expect(normalizeWinCondition("destroy-all")).toBe(WIN_CONDITION_IDS.DESTROY_ALL);
        expect(normalizeWinCondition("destroy-buildings")).toBe(WIN_CONDITION_IDS.DESTROY_BUILDINGS);
        expect(normalizeWinCondition("bogus")).toBe(WIN_CONDITION_IDS.DESTROY_BUILDINGS);
    });

    test("a side with nothing left but farms is beaten, also in destroy-all", () => {
        const world = new World();
        const match = createMatchState({ factions: ["factionA", "factionB"] });
        addBuilding(world, "factionA", "hq");
        const barracks = addBuilding(world, "factionB", "barracks");
        addBuilding(world, "factionB", "farm");
        const knownSides = new Set(["factionA", "factionB"]);
        const verdict = (winCondition) => evaluateMatchOutcome({
            world, match, winCondition, knownSides, playerFaction: "factionA", buildingDefs, unitDefs
        });
        expect(verdict("destroy-buildings").over).toBe(false);
        killEntity(barracks);
        for (const mode of ["destroy-buildings", "destroy-all"]) expect(verdict(mode).defeatedSides).toEqual(["factionB"]);
    });

    test("starting loadout (MCV + mine + truck, 0 buildings) is alive in all 3 modes", () => {
        const world = new World();
        const match = createMatchState({ factions: ["factionA", "factionB"] });
        for (const f of ["factionA", "factionB"]) {
            addUnit(world, f, "builder", { isBuilder: true });
            addUnit(world, f, "mobile-mine", { isBuilder: false });
            addUnit(world, f, "mine-truck", { isBuilder: false });
        }

        for (const mode of Object.values(WIN_CONDITION_IDS)) {
            const verdict = evaluateMatchOutcome({
                world,
                match,
                winCondition: mode,
                playerFaction: "factionA",
                buildingDefs,
                unitDefs
            });
            expect(verdict.over).toBe(false);
            expect(verdict.defeatedSides).toEqual([]);
        }
    });

    test("destroy-hq eliminates a side only once both HQ and MCV are gone, even while other buildings and tanks survive", () => {
        const world = new World();
        const match = createMatchState({ factions: ["factionA", "factionB"] });
        const knownSides = new Set(["factionA", "factionB"]);

        addBuilding(world, "factionA", "hq");
        const bHq = addBuilding(world, "factionB", "hq");
        const bMcv = addUnit(world, "factionB", "builder", { isBuilder: true });
        addBuilding(world, "factionB", "power");
        addBuilding(world, "factionB", "factory");
        addUnit(world, "factionB", "main-tank");

        // Losing HQ while packed/backup MCV lives -> still alive.
        killEntity(bHq);
        expect(evaluateMatchOutcome({
            world, match, winCondition: "destroy-hq", playerFaction: "factionA", knownSides, buildingDefs, unitDefs
        }).over).toBe(false);

        // Losing last MCV too -> eliminated despite power, factory, and main-tank standing.
        killEntity(bMcv);
        const verdict = evaluateMatchOutcome({
            world, match, winCondition: "destroy-hq", playerFaction: "factionA", knownSides, buildingDefs, unitDefs
        });
        expect(verdict).toMatchObject({
            over: true,
            outcome: "won",
            winner: "factionA",
            reason: "destroy-hq",
            defeatedSides: ["factionB"]
        });
    });

    test("destroy-buildings ignores passive walls, buried pipes, and combat units once vital buildings and MCVs fall", () => {
        const world = new World();
        const match = createMatchState({ factions: ["factionA", "factionB"] });
        const knownSides = new Set(["factionA", "factionB"]);

        addBuilding(world, "factionA", "hq");
        const bHq = addBuilding(world, "factionB", "hq");
        const bPower = addBuilding(world, "factionB", "power");
        addBuilding(world, "factionB", "wall");
        addBuilding(world, "factionB", "pylon");
        addBuilding(world, "factionB", "pipe", { buried: true });
        addUnit(world, "factionB", "rifle");

        // HQ destroyed, power plant still stands -> still alive.
        killEntity(bHq);
        expect(evaluateMatchOutcome({
            world, match, winCondition: "destroy-buildings", playerFaction: "factionA", knownSides, buildingDefs, unitDefs
        }).over).toBe(false);

        // Power destroyed -> only wall, pylon, buried pipe, and rifle left -> defeated.
        killEntity(bPower);
        const verdict = evaluateMatchOutcome({
            world, match, winCondition: "destroy-buildings", playerFaction: "factionA", knownSides, buildingDefs, unitDefs
        });
        expect(verdict).toMatchObject({
            over: true,
            outcome: "won",
            winner: "factionA",
            reason: "destroy-buildings",
            defeatedSides: ["factionB"]
        });
    });

    test("destroy-all keeps a side alive until all vital buildings and field units fall (ignoring off-map aircraft and animals)", () => {
        const world = new World();
        const match = createMatchState({ factions: ["factionA", "factionB"] });
        const knownSides = new Set(["factionA", "factionB"]);

        addBuilding(world, "factionA", "hq");
        const bTank = addUnit(world, "factionB", "main-tank");
        addUnit(world, "factionB", "a10-napalm", { airState: AIR_STATES.OFF_MAP_PASS });
        // Neutral animal without UnitComponent must not count.
        const animal = world.createEntity();
        animal.addComponent(new TransformComponent(0, 0));
        animal.addComponent(new HealthComponent(25));
        world.refreshEntity(animal);

        expect(collectSideAssets(world, { buildingDefs, unitDefs }).get("factionB").units).toBe(1);
        expect(evaluateMatchOutcome({
            world, match, winCondition: "destroy-all", playerFaction: "factionA", knownSides, buildingDefs, unitDefs
        }).over).toBe(false);

        killEntity(bTank);
        const verdict = evaluateMatchOutcome({
            world, match, winCondition: "destroy-all", playerFaction: "factionA", knownSides, buildingDefs, unitDefs
        });
        expect(verdict).toMatchObject({
            over: true,
            outcome: "won",
            winner: "factionA",
            reason: "destroy-all",
            defeatedSides: ["factionB"]
        });
    });

    test("supports 3-player FFA, allied team victory, and simultaneous draw", () => {
        // 3-player FFA: killing one enemy leaves match running until 2nd falls.
        const ffaWorld = new World();
        const ffaMatch = createMatchState({ factions: ["factionA", "factionB", "factionC"] });
        const ffaPlayers = [
            { faction: "factionA", team: "none", isHuman: true },
            { faction: "factionB", team: "none", isHuman: false },
            { faction: "factionC", team: "none", isHuman: false }
        ];
        const ffaKnown = new Set(["factionA", "factionB", "factionC"]);
        const aHq = addBuilding(ffaWorld, "factionA", "hq");
        const bHq = addBuilding(ffaWorld, "factionB", "hq");
        const cHq = addBuilding(ffaWorld, "factionC", "hq");

        killEntity(bHq);
        const mid = evaluateMatchOutcome({
            world: ffaWorld, match: ffaMatch, winCondition: "destroy-hq", players: ffaPlayers, playerFaction: "factionA", knownSides: ffaKnown, buildingDefs, unitDefs
        });
        expect(mid.over).toBe(false);
        expect(mid.defeatedSides).toEqual(["factionB"]);

        killEntity(cHq);
        const ffaEnd = evaluateMatchOutcome({
            world: ffaWorld, match: ffaMatch, winCondition: "destroy-hq", players: ffaPlayers, playerFaction: "factionA", knownSides: ffaKnown, buildingDefs, unitDefs
        });
        expect(ffaEnd).toMatchObject({ over: true, outcome: "won", winner: "factionA" });

        // Simultaneous mutual destruction -> draw.
        killEntity(aHq);
        const draw = evaluateMatchOutcome({
            world: ffaWorld, match: ffaMatch, winCondition: "destroy-hq", players: ffaPlayers, playerFaction: "factionA", knownSides: ffaKnown, buildingDefs, unitDefs
        });
        expect(draw).toMatchObject({ over: true, outcome: "draw", winner: null, reason: "mutual-destruction" });

        // Allied team victory: player A wiped out, ally C still alive against defeated B -> team 1 wins.
        const teamWorld = new World();
        const teamMatch = createMatchState({ factions: ["factionA", "factionB", "factionC"] });
        const teamPlayers = [
            { faction: "factionA", team: "1", isHuman: true },
            { faction: "factionC", team: "1", isHuman: false },
            { faction: "factionB", team: "2", isHuman: false }
        ];
        const teamKnown = new Set(["factionA", "factionB", "factionC"]);
        addBuilding(teamWorld, "factionC", "hq");
        const teamEnd = evaluateMatchOutcome({
            world: teamWorld, match: teamMatch, winCondition: "destroy-hq", players: teamPlayers, playerFaction: "factionA", knownSides: teamKnown, buildingDefs, unitDefs
        });
        expect(teamEnd).toMatchObject({
            over: true,
            outcome: "won",
            winningTeam: "team:1",
            winningSides: ["factionC"],
            defeatedSides: ["factionA", "factionB"]
        });
    });

    test("does not trigger defeat when only one side has entered the match", () => {
        const world = new World();
        const match = createMatchState({ factions: ["factionA", "factionB"] });
        const verdict = evaluateMatchOutcome({
            world,
            match,
            winCondition: "destroy-buildings",
            players: [{ faction: "factionA", isHuman: true }],
            playerFaction: "factionA",
            knownSides: new Set(["factionA"]),
            buildingDefs,
            unitDefs
        });
        expect(verdict.over).toBe(false);
    });

    test("COMMAND_TYPES.SURRENDER retires faction leftovers (empty buildings, stopped units), rejects duplicates, and round-trips through SaveLoad", () => {
        const world = new World();
        const match = createMatchState({ factions: ["factionA", "factionB"] });
        const cmdSys = new CommandSystem({ defaultPlayerId: "factionA" });
        const aHq = addBuilding(world, "factionA", "hq");
        const aTank = addUnit(world, "factionA", "main-tank");
        const bHq = addBuilding(world, "factionB", "hq");

        const cmd = cmdSys.enqueue(COMMAND_TYPES.SURRENDER, {}, { tick: 1, playerId: "factionA" });
        expect(validateCommand(cmd)).toEqual({ valid: true, errors: [] });

        const [first] = cmdSys.processTick(1, { world, match });
        expect(first.ok).toBe(true);
        expect(first.affectedIds).toEqual([aHq.id, aTank.id]);
        expect(hasFactionSurrendered(match, "factionA")).toBe(true);
        // GM28 Do #4 & #5: buildings stand empty, units stop, nobody is destroyed outright.
        expect(aHq.active).toBe(true);
        expect(aHq.getComponent(HealthComponent).isDead).toBe(false);
        expect(aHq.getComponent(BuildingComponent).empty).toBe(true);
        expect(aHq.getComponent(BuildingComponent).faction).toBe("neutral");
        expect(aTank.active).toBe(true);
        expect(aTank.getComponent(UnitComponent).commanderless).toBe(true);
        expect(aTank.getComponent(UnitComponent).faction).toBe("neutral");
        expect(bHq.active).toBe(true);
        expect(bHq.getComponent(BuildingComponent).faction).toBe("factionB");

        // Duplicate surrender fails cleanly.
        expect(surrenderSide("factionA", { match, world })).toEqual({
            ok: false,
            reason: "already_surrendered",
            destroyedIds: [],
            retiredIds: []
        });

        // Verify surrender state persists through SaveLoad.
        const saved = serializeMatch({ world, match, commandSystem: cmdSys, seed: 9 });
        const restoredWorld = new World();
        const { match: restoredMatch } = deserializeMatch(saved, { world: restoredWorld });
        expect(hasFactionSurrendered(restoredMatch, "factionA")).toBe(true);
        expect(hasFactionSurrendered(restoredMatch, "factionB")).toBe(false);
    });
});
