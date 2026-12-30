/**
 * Engineer capture & repair tests (U12 / Q46 / Q47).
 *
 * Covers UNCC Field Engineer, NALF Salvage Mechanic, GEC Chemical Survey Engineer,
 * and generic base `engineer`: capturing live enemy buildings, empty buildings, and
 * capturable neutral buildings; rejecting friendly, allied, wall, line post, mobile
 * mine, constructing, selling, and ordinary neutral buildings; clearing turret target;
 * two-engineer race; free repair beside friendly buildings only; and SelectionSystem
 * right-click capture vs mixed-group attack.
 */

import fs from "fs";
import { World } from "../../World.js";
import {
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    SelectableComponent,
    TransformComponent,
    UnitComponent
} from "../../Component.js";
import { LinePostComponent } from "../../economy/NetworkLines.js";
import { MobileMineComponent } from "../../economy/MobileMineSystem.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { createMatchState } from "../../../game/matchState.js";
import { NEUTRAL_FACTION } from "../../../data/gameData.js";
import {
    ENGINEER_UNIT_TYPES,
    isCapturableBuilding,
    isEngineerEntity
} from "../../../game/winConditions.js";
import { RepairSystem } from "../RepairSystem.js";
import { SelectionSystem } from "../../SelectionSystem.js";

const T = 48;
const repairRules = JSON.parse(fs.readFileSync("public/assets/data/rules.json", "utf8")).repair;

function setup() {
    const world = new World();
    const match = createMatchState();
    Object.assign(match.resources.factionA, { concrete: 100, steel: 100 });
    Object.assign(match.resources.factionB, { concrete: 100, steel: 100 });
    Object.assign(match.resources.factionC, { concrete: 100, steel: 100 });
    const events = [];
    const repairSys = new RepairSystem(world, {
        match,
        rules: repairRules,
        tileSize: T,
        onEvent: (ev) => events.push(ev)
    });
    world.addSystem(repairSys);
    const cmdSys = new CommandSystem({ defaultPlayerId: "player1", enforceOwnership: false });

    const addBuilding = (buildingType, {
        playerId = "player2",
        faction = "factionB",
        team = "2",
        colorIndex = 1,
        x = 5 * T,
        y = 5 * T,
        hp = 100,
        maxHp = 100,
        empty = false,
        formerSide = null,
        capturable = false,
        constructing = false,
        selling = false,
        isWall = false,
        withCombat = false,
        withLinePost = false,
        withMobileMine = false
    } = {}) => {
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent(x, y));
        const health = new HealthComponent(maxHp);
        health.currentHealth = hp;
        entity.addComponent(health);
        const b = new BuildingComponent(buildingType, faction, 500, playerId, team, colorIndex);
        b.footprintWidth = 2 * T;
        b.footprintHeight = 2 * T;
        b.empty = empty;
        b.formerSide = formerSide;
        b.capturable = capturable;
        b.constructing = constructing;
        b.selling = selling;
        b.isWall = isWall;
        b.costs = { concrete: 10, steel: 10 };
        entity.addComponent(b);
        entity.addComponent(new SelectableComponent(T, T));
        if (withCombat) {
            const combat = new CombatComponent(20, 200, 1);
            combat.target = { id: 999 };
            combat.repositioning = true;
            entity.addComponent(combat);
        }
        if (withLinePost) entity.addComponent(new LinePostComponent("track"));
        if (withMobileMine) entity.addComponent(new MobileMineComponent());
        return world.refreshEntity(entity);
    };

    const addUnit = (unitType, {
        playerId = "player1",
        faction = "factionA",
        team = "1",
        colorIndex = 0,
        x = 5 * T + 50,
        y = 5 * T,
        isEngineer
    } = {}) => {
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent(x, y));
        entity.addComponent(new HealthComponent(60));
        const u = new UnitComponent(unitType, faction, 0, playerId, team, colorIndex);
        if (isEngineer !== undefined) u.isEngineer = isEngineer;
        entity.addComponent(u);
        entity.addComponent(new MovementComponent());
        entity.addComponent(new CommandComponent());
        entity.addComponent(new SelectableComponent(16, 16));
        return world.refreshEntity(entity);
    };

    const step = (seconds = 1) => {
        const ticks = Math.round(seconds * 15);
        for (let i = 0; i < ticks; i++) world.update(1 / 15);
    };

    return { world, match, repairSys, cmdSys, events, addBuilding, addUnit, step };
}

describe("U12: Engineers capture and repair", () => {
    test.each([
        ["engineer", "factionA", "player1", "1", 0],
        ["field-engineer", "factionA", "player1", "1", 0],
        ["salvage-mechanic", "factionB", "player2", "2", 1],
        ["chemical-survey-engineer", "factionC", "player3", "3", 2]
    ])("%s recognizes engineer identity and captures a live enemy building on arrival", (unitType, faction, playerId, team, colorIndex) => {
        const { world, match, repairSys, cmdSys, events, addBuilding, addUnit } = setup();
        expect(ENGINEER_UNIT_TYPES).toContain(unitType);

        const enemyTeam = team === "1" ? "2" : "1";
        const enemyFaction = faction === "factionB" ? "factionA" : "factionB";
        const enemyPlayer = playerId === "player2" ? "player1" : "player2";

        const turret = addBuilding("turret", {
            playerId: enemyPlayer,
            faction: enemyFaction,
            team: enemyTeam,
            colorIndex: 7,
            x: 5 * T,
            y: 5 * T,
            withCombat: true
        });
        const eng = addUnit(unitType, {
            playerId,
            faction,
            team,
            colorIndex,
            x: 5 * T + T + 12,
            y: 5 * T
        });

        expect(isEngineerEntity(eng)).toBe(true);
        cmdSys.enqueue(COMMAND_TYPES.CAPTURE, { entityIds: [eng.id], targetId: turret.id }, { tick: 1, playerId });
        const [res] = cmdSys.processTick(1, { world, match });
        expect(res.ok).toBe(true);

        repairSys.update(1 / 15);

        const b = turret.getComponent(BuildingComponent);
        expect(b.playerId).toBe(playerId);
        expect(b.faction).toBe(faction);
        expect(b.team).toBe(team);
        expect(b.colorIndex).toBe(colorIndex);
        expect(b.empty).toBe(false);
        expect(b.formerSide).toBeNull();
        expect(b.powered).toBe(true);
        expect(b.repairing).toBe(false);
        expect(b.selling).toBe(false);
        expect(turret.getComponent(CombatComponent).target).toBeNull();
        expect(turret.getComponent(CombatComponent).repositioning).toBe(false);
        expect(eng.active).toBe(false);

        expect(events).toHaveLength(1);
        expect(events[0]).toMatchObject({
            type: "building-captured",
            buildingId: turret.id,
            buildingType: "turret",
            side: playerId,
            faction,
            previousSide: enemyPlayer,
            wasEmpty: false,
            engineerId: eng.id
        });
    });

    test("captures live enemy HQ and barracks, and refuses invalid targets", () => {
        const { world, match, cmdSys, addBuilding, addUnit } = setup();
        const eng = addUnit("field-engineer", { playerId: "player1", faction: "factionA", team: "1" });

        const enemyHq = addBuilding("hq", { playerId: "player2", faction: "factionB", team: "2" });
        const enemyBarracks = addBuilding("barracks", { playerId: "player2", faction: "factionB", team: "2" });
        const friendly = addBuilding("factory", { playerId: "player1", faction: "factionA", team: "1" });
        const allied = addBuilding("factory", { playerId: "player3", faction: "factionC", team: "1" });
        const wall = addBuilding("wall", { playerId: "player2", faction: "factionB", team: "2", isWall: true });
        const post = addBuilding("track", { playerId: "player2", faction: "factionB", team: "2", withLinePost: true });
        const mine = addBuilding("mobile-mine", { playerId: "player2", faction: "factionB", team: "2", withMobileMine: true });
        const building = addBuilding("barracks", { playerId: "player2", faction: "factionB", team: "2", constructing: true });
        const selling = addBuilding("barracks", { playerId: "player2", faction: "factionB", team: "2", selling: true });
        const neutralHouse = addBuilding("house", { playerId: NEUTRAL_FACTION, faction: NEUTRAL_FACTION, team: null, capturable: false });
        const neutralTech = addBuilding("radio-tower", { playerId: NEUTRAL_FACTION, faction: NEUTRAL_FACTION, team: null, capturable: true });
        const emptyOld = addBuilding("barracks", { playerId: NEUTRAL_FACTION, faction: NEUTRAL_FACTION, team: null, empty: true, formerSide: "player2" });

        expect(isCapturableBuilding(enemyHq, eng)).toBe(true);
        expect(isCapturableBuilding(enemyBarracks, eng)).toBe(true);
        expect(isCapturableBuilding(neutralTech, eng)).toBe(true);
        expect(isCapturableBuilding(emptyOld, eng)).toBe(true);

        expect(isCapturableBuilding(friendly, eng)).toBe(false);
        expect(isCapturableBuilding(allied, eng)).toBe(false);
        expect(isCapturableBuilding(wall, eng)).toBe(false);
        expect(isCapturableBuilding(post, eng)).toBe(false);
        expect(isCapturableBuilding(mine, eng)).toBe(false);
        expect(isCapturableBuilding(building, eng)).toBe(false);
        expect(isCapturableBuilding(selling, eng)).toBe(false);
        expect(isCapturableBuilding(neutralHouse, eng)).toBe(false);

        cmdSys.enqueue(COMMAND_TYPES.CAPTURE, { entityIds: [eng.id], targetId: friendly.id }, { tick: 1, playerId: "player1" });
        cmdSys.enqueue(COMMAND_TYPES.CAPTURE, { entityIds: [eng.id], targetId: allied.id }, { tick: 1, playerId: "player1" });
        cmdSys.enqueue(COMMAND_TYPES.CAPTURE, { entityIds: [eng.id], targetId: neutralHouse.id }, { tick: 1, playerId: "player1" });
        const results = cmdSys.processTick(1, { world, match });
        for (const r of results) {
            expect(r.ok).toBe(false);
            expect(r.reason).toBe("target_not_capturable");
        }
    });

    test("two engineers ordered to capture the same enemy building: first consumes & captures, second stops alive", () => {
        const { world, match, repairSys, cmdSys, events, addBuilding, addUnit } = setup();
        const target = addBuilding("barracks", { playerId: "player2", faction: "factionB", team: "2", x: 5 * T, y: 5 * T });
        const eng1 = addUnit("salvage-mechanic", { playerId: "player1", faction: "factionA", team: "1", x: 5 * T + T + 8, y: 5 * T });
        const eng2 = addUnit("salvage-mechanic", { playerId: "player1", faction: "factionA", team: "1", x: 5 * T + T + 12, y: 5 * T });

        cmdSys.enqueue(COMMAND_TYPES.CAPTURE, { entityIds: [eng1.id, eng2.id], targetId: target.id }, { tick: 1, playerId: "player1" });
        const [res] = cmdSys.processTick(1, { world, match });
        expect(res.ok).toBe(true);
        expect(res.affectedIds).toEqual([eng1.id, eng2.id]);

        repairSys.update(1 / 15);

        expect(target.getComponent(BuildingComponent).playerId).toBe("player1");
        expect(eng1.active).toBe(false);
        expect(eng2.active).toBe(true);
        expect(eng2.getComponent(CommandComponent).currentCommand).toBeNull();
        expect(events).toHaveLength(1);
    });

    test("all three faction engineer types repair damaged friendly buildings for free and ignore enemy buildings", () => {
        for (const unitType of ["field-engineer", "salvage-mechanic", "chemical-survey-engineer"]) {
            const { match, addBuilding, addUnit, step } = setup();
            const friendly = addBuilding("factory", { playerId: "player1", faction: "factionA", team: "1", x: 5 * T, y: 5 * T, hp: 50 });
            const enemy = addBuilding("factory", { playerId: "player2", faction: "factionB", team: "2", x: 5 * T + 3 * T, y: 5 * T, hp: 50 });
            addUnit(unitType, { playerId: "player1", faction: "factionA", team: "1", x: 5 * T + T + 10, y: 5 * T });

            const steelBefore = match.resources.factionA.steel;
            const concreteBefore = match.resources.factionA.concrete;
            step(10);

            expect(friendly.getComponent(HealthComponent).currentHealth).toBeGreaterThan(50);
            expect(enemy.getComponent(HealthComponent).currentHealth).toBe(50);
            expect(match.resources.factionA.steel).toBe(steelBefore);
            expect(match.resources.factionA.concrete).toBe(concreteBefore);
        }
    });

    test("SelectionSystem right-click on enemy building returns capture for engineers only, attack for mixed groups", () => {
        const { world, cmdSys, addBuilding, addUnit } = setup();
        const selection = new SelectionSystem(world, null, "player1");
        selection.commandSystem = cmdSys;
        selection.getEntityAtPosition = (x, y) => {
            for (const entity of world.entities.values()) {
                if (!entity.active) continue;
                const pos = entity.getComponent(TransformComponent);
                if (pos && Math.hypot(pos.x - x, pos.y - y) < 32) return entity;
            }
            return null;
        };

        const enemyBld = addBuilding("barracks", { playerId: "player2", faction: "factionB", team: "2", x: 5 * T, y: 5 * T });
        const eng = addUnit("field-engineer", { playerId: "player1", faction: "factionA", team: "1", x: 2 * T, y: 5 * T });
        const tank = addUnit("main-tank", { playerId: "player1", faction: "factionA", team: "1", x: 2 * T, y: 6 * T });

        selection.selectedEntities.add(eng);
        const engAction = selection.resolveRightClickOrder({ worldPos: { x: 5 * T, y: 5 * T } });
        expect(engAction).toMatchObject({ kind: "capture", target: enemyBld, engineerIds: [eng.id] });

        selection.issueCommandToSelected(engAction.kind, { targetId: enemyBld.id, entityIds: engAction.engineerIds });
        expect(cmdSys.queue.pending.some((c) => c.type === COMMAND_TYPES.CAPTURE && c.payload.targetId === enemyBld.id)).toBe(true);

        selection.selectedEntities.add(tank);
        const mixedAction = selection.resolveRightClickOrder({ worldPos: { x: 5 * T, y: 5 * T } });
        expect(mixedAction).toMatchObject({ kind: "attack", target: enemyBld });
    });
});
