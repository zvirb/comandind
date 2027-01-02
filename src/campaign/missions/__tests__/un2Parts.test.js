/** The parts of UN 2 in the real match, one at a time (CM21). */

import { baseAfterUn1 } from "../../../../tests/helpers/baseAfterUn1.js";
import { MissionPlayer, loadMissionData } from "../../../../tests/helpers/missionPlayer.js";
import { playBelt } from "../../../../tests/helpers/playUn2.js";
import { COMMAND_TYPES } from "../../../core/CommandSystem.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { BuildingComponent, CommandComponent, MovementComponent, TransformComponent } from "../../../ecs/index.js";
import { areSidesEnemies } from "../../../ecs/combat/targeting.js";
import { resolveMissionForDifficulty } from "../../campaignDifficulty.js";
import { checkMissionRules } from "../../missionRulesChecker.js";
import { loadMissionFile } from "../../missionFile.js";
import { buildMissionFile, buildMissionMap } from "../index.js";

const TILE = 48;
const YOU = "player1";
const ALLIES = ["player3", "player4"];

let base;
let player;
beforeAll(async () => {
    base = await baseAfterUn1();
}, 60_000);
afterEach(() => {
    player?.leave();
    player = null;
});
const start = (difficulty = "easy") => MissionPlayer.start({ campaignId: "un", missionNumber: 2, difficulty, carryOver: base });
const act = (action) => player.runtime._executeAction(action);

test("the mission keeps the rules on every level, and allies get no extra numbers", async () => {
    const { rules } = await loadMissionData();
    const mission = loadMissionFile(buildMissionFile("un", 2));
    const columnOf = ({ events }) => events.find(({ id }) => id === "pact").actions.find(({ type }) => type === "spawn").spawns[0].count;
    for (const level of ["easy", "normal", "hard", "brutal"]) {
        const scaled = resolveMissionForDifficulty(mission, level, { rules, playerSide: YOU });
        const result = checkMissionRules(scaled, { playerSide: YOU });
        expect(result.errors ?? result.violations ?? result).toEqual([]);
        expect(columnOf(scaled)).toBe(columnOf(mission));
    }
});

test("the map is the same every time, and its haul road is open from the field to the Works", () => {
    const map = buildMissionMap({ id: "un-2" });
    expect(buildMissionMap({ id: "un-2" })).toEqual(map);
    expect(map.terrain).toHaveLength(256);
    const { convoys } = buildMissionFile("un", 2);
    for (const { spawn, waypoints } of convoys) {
        const route = [spawn, ...waypoints];
        for (const [i, to] of route.slice(1).entries()) {
            const from = route[i];
            for (let t = 0; t <= 1; t += 0.02) {
                const x = Math.round(from.tx + (to.tx - from.tx) * t);
                const y = Math.round(from.ty + (to.ty - from.ty) * t);
                expect(`${x},${y} ${map.terrain[y][x]}`).not.toMatch(/rock|water/);
            }
        }
    }
});

describe("in a match", () => {
    test("the base of UN 1 comes along to the north-east, with the wall lifted and cracked", async () => {
        player = await start();
        player.run(4);
        expect(player.scene.tileMap.width).toBe(256);
        expect(player.hasOn("command-post", 128 + 41, 56)).toBe(true);
        expect([64, 65, 66, 67].map((ty) => player.hasOn("blast-wall", 190, ty))).toEqual([true, false, false, false]);
        expect(player.goal("crystals")).toMatchObject({ hidden: false, done: false });
        for (const ally of ALLIES) expect(areSidesEnemies(YOU, ally, player.scene.world)).toBe(false);
        expect(areSidesEnemies(YOU, "player2", player.scene.world)).toBe(true);
    });

    test("one order burns every crystal at the wall, and concrete fits on the ground after it", async () => {
        player = await start();
        player.run(4);
        const { selectionSystem } = player.scene;
        selectionSystem.selectOnly(player.units("crystal-burner"));
        expect(selectionSystem.resolveRightClickOrder({ worldPos: { x: 191.5 * TILE, y: 66.5 * TILE } })).toMatchObject({ kind: "burn" });
        player.order(COMMAND_TYPES.HARVEST, { entityIds: player.units("crystal-burner").map(({ id }) => id), x: 190.5 * TILE, y: 66.5 * TILE });
        player.run(150, { until: () => player.goal("crystals").done });
        expect(player.goal("crystals").done).toBe(true);
        expect(player.base.evaluate(YOU, "blast-wall", 190, 66).valid).toBe(true);
    }, 120_000);

    test("a convoy waits for its event, brings goods in, and its loss is told and counted", async () => {
        player = await start();
        player.run(4);
        const convoy = player.runtime.convoyTracker.convoys[0];
        expect(convoy.trucks).toHaveLength(0);
        act({ type: "start-convoy", convoyId: "first-convoy" });
        player.run(9);
        expect(convoy.trucks).toHaveLength(2);
        const [first, second] = player.units("harvester", "player4");
        const before = player.stock.crystal ?? 0;
        Object.assign(first.getComponent(TransformComponent), { x: 110.5 * TILE, y: 98.5 * TILE });
        first.getComponent(CommandComponent).clearCommands();
        first.getComponent(MovementComponent).stop();
        convoy.trucks.find(({ entityId }) => entityId === first.id).waypointIndex = convoy.waypoints.length - 1;
        player.run(60, { until: () => convoy.arrived === 1 });
        expect(convoy.arrived).toBe(1);
        expect(player.stock.crystal).toBeGreaterThanOrEqual(before + 8);
        player.scene.world.removeEntity(second);
        player.run(1);
        expect(convoy.destroyed).toBe(1);
        expect(player.said.some(({ text }) => text.startsWith("We've lost a harvester"))).toBe(true);
        expect(player.goal("convoys")).toMatchObject({ failed: false, progress: "1 of 4 in, 1 lost" });
    }, 120_000);

    test("the camp counts while Geneva stands in it, and its furnaces must stand", async () => {
        player = await start();
        player.run(4);
        act({ type: "spawn", side: "player3", spawns: [
            { kind: "building", type: "sealed-crystal-furnace", owner: "player3", tx: 100, ty: 82, tag: "furnace" },
            { kind: "unit", type: "precision-tank", owner: "player3", tx: 103, ty: 88 }
        ] });
        act({ type: "spawn", side: YOU, spawns: [{ kind: "unit", type: "containment-rifleman", owner: YOU, tx: 98, ty: 88 }] });
        act({ type: "reveal-goal", goalId: "furnaces-burn" });
        player.run(10);
        expect(parseInt(player.goal("furnaces-burn").progress, 10)).toBeGreaterThan(7);
        const furnace = player.things(BuildingComponent, "sealed-crystal-furnace", "player3")[0];
        player.scene.world.removeEntity(furnace);
        player.run(2);
        expect(player.ended).toMatchObject({ outcome: "lost" });
    }, 120_000);

    test("a saved match goes on with its convoy, crystals and goals", async () => {
        player = await start();
        player.run(345, { play: playBelt() });
        expect(player.runtime.convoyTracker.convoys[0].trucks).toHaveLength(2);
        const saved = await player.scene.packMatch();
        const hash = hashSimState(player.scene.world);
        const memory = player.runtime.hash();
        const goals = player.runtime.getGoals().map(({ id, done, hidden }) => [id, done, hidden]);
        player.leave();

        player = await MissionPlayer.resume(saved);
        expect(player.runtime.hash()).toBe(memory);
        expect(hashSimState(player.scene.world)).toBe(hash);
        expect(player.runtime.getGoals().map(({ id, done, hidden }) => [id, done, hidden])).toEqual(goals);
        player.seconds = 345;
        const convoy = player.runtime.convoyTracker.convoys[0];
        player.run(200, { play: playBelt(), until: () => convoy.arrived + convoy.destroyed === 2 });
        expect(convoy.arrived).toBeGreaterThan(0);
    }, 200_000);
});
