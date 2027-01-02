/** The parts of UN 3 in the real match, one at a time (CM22), with the truce of CM24. */

import { baseAfterUn1 } from "../../../../tests/helpers/baseAfterUn1.js";
import { baseAfterUn2 } from "../../../../tests/helpers/baseAfterUn2.js";
import { MissionPlayer, loadMissionData } from "../../../../tests/helpers/missionPlayer.js";
import { COMMAND_TYPES } from "../../../core/CommandSystem.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { BuildingComponent, HealthComponent, TransformComponent, UnitComponent } from "../../../ecs/index.js";
import { TargetGrid } from "../../../ecs/combat/TargetGrid.js";
import { areSidesEnemies } from "../../../ecs/combat/targeting.js";
import { resolveMissionForDifficulty } from "../../campaignDifficulty.js";
import { serializeCampaignCarryOver } from "../../carryOver.js";
import { checkMissionRules } from "../../missionRulesChecker.js";
import { loadMissionFile } from "../../missionFile.js";
import { buildMissionFile, buildMissionMap } from "../index.js";

const TILE = 48;
const YOU = "player1";
const SIDES = [YOU, "player2", "player3", "player4"];

let player;
afterEach(() => {
    player?.leave();
    player = null;
});
const start = () => MissionPlayer.start({ campaignId: "un", missionNumber: 3, difficulty: "easy" });
const act = (action) => player.runtime._executeAction(action, {});
const tagged = (tag, owner = YOU) => player.units(null, owner).filter((unit) => unit.getComponent(UnitComponent).missionTag === tag);
const putAt = (unit, tx, ty) => Object.assign(unit.getComponent(TransformComponent), { x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE });

test("the mission keeps the rules on every level", async () => {
    const { rules } = await loadMissionData();
    const mission = loadMissionFile(buildMissionFile("un", 3));
    for (const level of ["easy", "normal", "hard", "brutal"]) {
        expect(checkMissionRules(resolveMissionForDifficulty(mission, level, { rules, playerSide: YOU }), { playerSide: YOU }).violations).toEqual([]);
    }
});

test("the map is the same every time, and both ways through the ridge are open", () => {
    const map = buildMissionMap({ id: "un-3" });
    expect(buildMissionMap({ id: "un-3" })).toEqual(map);
    expect(map.terrain).toHaveLength(512);
    for (const row of [212, 286]) {
        for (let x = 286; x <= 316; x++) expect(`${x},${row} ${map.terrain[row][x]}`).not.toMatch(/rock|water/);
    }
    expect(map.terrain[250].slice(286, 316).some((tile) => tile.startsWith("rock"))).toBe(true);
});

describe("in a match", () => {
    test("a builder comes when no headquarters was left, and none when there is one", async () => {
        player = await start();
        player.run(1);
        expect(player.units("builder")).toHaveLength(1);
        player.leave();
        player = await MissionPlayer.start({ campaignId: "un", missionNumber: 3, difficulty: "easy", carryOver: await baseAfterUn2() });
        player.run(1);
        expect(player.standing("command-post")).toHaveLength(1);
        expect(player.units("builder")).toHaveLength(0);
    }, 120_000);

    test("Geneva's own buildings from the last mission turn against you with the rest of Geneva", async () => {
        player = await MissionPlayer.start({ campaignId: "un", missionNumber: 2, difficulty: "easy", carryOver: await baseAfterUn1() });
        act({ type: "spawn", side: "player3", spawns: [{ kind: "building", type: "sealed-crystal-furnace", owner: "player3", tx: 150, ty: 74 }] });
        player.run(2);
        const carryOver = serializeCampaignCarryOver(player.scene.captureCarryOver());
        player.leave();
        player = await MissionPlayer.start({ campaignId: "un", missionNumber: 3, difficulty: "easy", carryOver });
        player.run(1);
        const old = player.things(BuildingComponent, "sealed-crystal-furnace", "player3").find((entity) => player.placeOf(entity).tx < 200);
        expect(old.getComponent(BuildingComponent).team).toBe("3");
        const grid = new TargetGrid(player.scene.world.entities);
        expect(grid.foesOf(YOU)).toContain("player3");
    }, 120_000);

    test("the column changes hands where it stands, as worn as it was, and all of it can drive off", async () => {
        player = await start();
        player.run(3);
        expect(areSidesEnemies("player2", "player3", player.scene.world)).toBe(true);
        const truck = tagged("column", "player4").find((unit) => unit.getComponent(UnitComponent).unitType === "cargo-truck");
        const health = truck.getComponent(HealthComponent);
        health.currentHealth = health.maxHealth / 2;
        act({ type: "hand-over", tag: "column", side: YOU });
        player.run(1);
        expect(tagged("column", "player4")).toHaveLength(0);
        const column = tagged("column");
        expect(column).toHaveLength(8);
        const shares = column.map((unit) => unit.getComponent(HealthComponent)).map(({ currentHealth, maxHealth }) => currentHealth / maxHealth);
        expect(Math.min(...shares)).toBeCloseTo(0.5, 1);
        const before = column.map((unit) => player.placeOf(unit).tx);
        player.send("move", column, 325, 226);
        player.run(45);
        column.forEach((unit, i) => expect(player.placeOf(unit).tx).toBeLessThan(before[i] - 4));
    }, 120_000);

    test("the column counts once it is behind the wall, and the mission is lost when too few are left", async () => {
        player = await start();
        player.run(3);
        act({ type: "hand-over", tag: "column", side: YOU });
        act({ type: "reveal-goal", goalId: "home" });
        player.run(1);
        const column = tagged("column");
        column.slice(0, 2).forEach((unit, i) => putAt(unit, 150 + i * 4, 200));
        player.run(1);
        expect(player.goal("home")).toMatchObject({ done: false, failed: false, progress: "2 of 5 there" });
        for (const unit of column.slice(4)) player.scene.world.removeEntity(unit);
        player.run(2);
        expect(player.ended).toMatchObject({ outcome: "lost" });
    }, 120_000);

    test("whoever lets the column be shot where it waits has lost", async () => {
        player = await MissionPlayer.start({ campaignId: "un", missionNumber: 3, difficulty: "easy", carryOver: await baseAfterUn2() });
        player.run(1);
        for (const truck of player.units(null, "player4").filter((entity) => entity.missionTag === "column").slice(0, 4)) truck.getComponent(HealthComponent).takeDamage(99999);
        player.run(3);
        expect(player.ended.outcome).toBe("lost");
    }, 120_000);

    test("the lost squad flies home, and nobody counts as lost on board", async () => {
        player = await start();
        player.run(3);
        act({ type: "hand-over", tag: "stranded", side: YOU });
        act({ type: "spawn", side: YOU, spawns: [{ kind: "unit", type: "transport-helicopter", owner: YOU, tx: 320, ty: 290 }] });
        act({ type: "reveal-goal", goalId: "airlift" });
        player.run(1);
        const [helicopter] = player.units("transport-helicopter");
        player.order(COMMAND_TYPES.LOAD_TRANSPORT, { entityIds: tagged("stranded").map(({ id }) => id), targetId: helicopter.id });
        player.run(90, { until: () => tagged("stranded").length === 0 });
        expect(tagged("stranded")).toHaveLength(0);
        player.run(2);
        expect(player.goal("airlift")).toMatchObject({ failed: false, done: false });
        player.order(COMMAND_TYPES.UNLOAD_TRANSPORT, { entityIds: [helicopter.id], x: 160.5 * TILE, y: 200.5 * TILE });
        player.run(240, { until: () => player.goal("airlift").done });
        expect(player.goal("airlift").done).toBe(true);
    }, 200_000);

    test("nobody shoots on the day of truce, also not after a saved match is loaded", async () => {
        player = await start();
        player.run(3);
        act({ type: "spawn", side: YOU, spawns: [{ kind: "unit", type: "containment-rifleman", owner: YOU, tx: 225, ty: 200, count: 4, tag: "line" }] });
        act({ type: "spawn", side: "player2", spawns: [{ kind: "unit", type: "militia-fighter", owner: "player2", tx: 228, ty: 200, count: 4, tag: "line" }] });
        act({ type: "attack-move", side: "player2", tag: "line", target: { tx: 225, ty: 200 } });
        player.run(2);
        act({ type: "truce" });
        const health = () => [...tagged("line"), ...tagged("line", "player2")].map((unit) => unit.getComponent(HealthComponent).currentHealth);
        player.run(3); // shots that were on their way
        const before = health();
        player.run(10);
        expect(health()).toEqual(before);
        const saved = await player.scene.packMatch();
        const hash = hashSimState(player.scene.world);
        player.leave();

        player = await MissionPlayer.resume(saved);
        expect(hashSimState(player.scene.world)).toBe(hash);
        for (const a of SIDES) for (const b of SIDES) expect(areSidesEnemies(a, b, player.scene.world)).toBe(false);
        player.run(10);
        expect(health()).toEqual(before);
        act({ type: "leave-map", side: "player2" });
        player.run(1);
        expect(player.units(null, "player2")).toHaveLength(0);
    }, 200_000);

    test("a raid on the aid post isn't announced once the column is reached", async () => {
        player = await start();
        player.run(3);
        player.runtime.goalStates.get("reach").done = true;
        player.runtime.elapsedSeconds = 990;
        player.run(20);
        expect(player.said.some(({ text }) => text.startsWith("They're lining up"))).toBe(false);
        expect(tagged("aid-post-raid", "player3")).toHaveLength(0);
    }, 60_000);
});
