/** The parts of UN 1 in the real match, one at a time (CM20, CM24). */

import { MissionPlayer, loadMissionData } from "../../../../tests/helpers/missionPlayer.js";
import { playSteadily } from "../../../../tests/helpers/playUn1.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { BuildingComponent, CommandComponent, MovementComponent, TransformComponent, UnitComponent } from "../../../ecs/index.js";
import { resolveMissionForDifficulty } from "../../campaignDifficulty.js";
import { checkMissionRules } from "../../missionRulesChecker.js";
import { loadMissionFile } from "../../missionFile.js";
import { buildMissionFile, buildMissionMap } from "../index.js";

const TILE = 48;
const start = (difficulty = "easy") => MissionPlayer.start({ campaignId: "un", missionNumber: 1, difficulty });
const familyOf = (p, id) => p.units("civilian", "neutral").filter((unit) => unit.getComponent(UnitComponent).missionTag === `evacuee:${id}`);
const group = (p, id) => p.runtime.evacuees.find((one) => one.id === id);

let player;
afterEach(() => {
    player?.leave();
    player = null;
});

test("the mission keeps the rules on every level", async () => {
    const { rules } = await loadMissionData();
    const mission = loadMissionFile(buildMissionFile("un", 1));
    for (const level of ["easy", "normal", "hard", "brutal"]) {
        const result = checkMissionRules(resolveMissionForDifficulty(mission, level, { rules, playerSide: "player1" }), { playerSide: "player1" });
        expect(result.errors ?? result.violations ?? result).toEqual([]);
    }
});

test("the map is the same every time, and the ridge only opens at the road and the wadi", () => {
    const map = buildMissionMap({ id: "un-1" });
    expect(buildMissionMap({ id: "un-1" })).toEqual(map);
    const isShut = (x, y) => /^(rock|water)-/.test(map.terrain[y][x]) || (x === 62 && ((y >= 58 && y <= 68) || (y >= 106 && y <= 109)));
    const seen = new Set(["43,58"]);
    const open = [[43, 58]];
    while (open.length > 0) {
        const [x, y] = open.pop();
        for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
            if (nx < 0 || ny < 0 || nx > 127 || ny > 127 || seen.has(`${nx},${ny}`) || isShut(nx, ny)) continue;
            seen.add(`${nx},${ny}`);
            open.push([nx, ny]);
        }
    }
    expect(seen.has("41,44")).toBe(true); // the relief camp
    expect(seen.has("98,40")).toBe(false); // the town
});

describe("in a match", () => {
    test("the harbour has no computer player, and the town stands where the story has it", async () => {
        player = await start();
        const harbour = player.scene.match.players.find(({ id }) => id === "player2");
        expect(harbour).toMatchObject({ isHuman: false, aiDifficulty: null });
        expect(player.scene.match.neutralTowns.map(({ name }) => name)).toEqual(["Marsa Zarqa"]);
        player.run(3);
        expect(player.ended).toBeNull();
        expect(player.units(null, "player2")).toHaveLength(0);
    });

    test("a family walks out, lies down while raiders are near, and is gone from the map once it is in the camp", async () => {
        player = await start();
        player.run(1);
        const { runtime } = player;
        runtime._executeAction({ type: "release-evacuees", groupId: "net-menders" });
        player.run(3);
        const before = player.placeOf(familyOf(player, "net-menders")[0]);
        player.run(6);
        const walked = player.placeOf(familyOf(player, "net-menders")[0]);
        expect(Math.hypot(walked.tx - before.tx, walked.ty - before.ty)).toBeGreaterThan(2);

        const near = { tx: Math.round(walked.tx) - 5, ty: Math.round(walked.ty) };
        runtime._executeAction({ type: "spawn", side: "player2", spawns: [{ kind: "unit", type: "militia-fighter", owner: "player2", ...near, tag: "scare" }] });
        player.run(2);
        expect(group(player, "net-menders").hiding).toBe(true);
        for (const raider of player.units(null, "player2")) player.scene.world.removeEntity(raider);
        player.run(6);
        expect(group(player, "net-menders").hiding).toBe(false);

        player.run(160, { until: () => group(player, "net-menders").status === "arrived" });
        expect(group(player, "net-menders")).toMatchObject({ status: "arrived", arrived: 5, lost: 0, passedGate: true });
        expect(familyOf(player, "net-menders")).toHaveLength(0);
    }, 120_000);

    test("raiders break a closed wall and go for the boats; seven at the boats lose the mission", async () => {
        player = await start();
        player.run(1);
        const walls = () => player.buildings("blast-wall").length;
        const { runtime } = player;
        runtime._executeAction({ type: "spawn", side: "player1", spawns: [60, 61, 62, 63, 64, 65, 66, 106, 107, 108, 109].map((ty) => ({ kind: "building", type: "blast-wall", owner: "player1", tx: 62, ty })) });
        for (const rifleman of player.units("containment-rifleman")) player.scene.world.removeEntity(rifleman);
        player.run(1);
        const whole = walls();
        runtime._executeAction({ type: "spawn", side: "player2", spawns: [{ kind: "unit", type: "recoilless-gunner", owner: "player2", tx: 59, ty: 63, count: 7, tag: "test-raid" }] });
        runtime._executeAction({ type: "attack-move", side: "player2", tag: "test-raid", target: { tx: 75, ty: 62 } });
        player.run(60, { until: () => walls() < whole });
        expect(walls()).toBeLessThan(whole);
        player.run(40, { until: () => player.units("recoilless-gunner", "player2").some((raider) => player.placeOf(raider).tx > 64) });
        expect(player.units("recoilless-gunner", "player2").some((raider) => player.placeOf(raider).tx > 64)).toBe(true);

        for (const [i, raider] of player.units("recoilless-gunner", "player2").entries()) {
            Object.assign(raider.getComponent(TransformComponent), { x: (92 + i * 2) * TILE, y: 17 * TILE });
            raider.getComponent(CommandComponent).clearCommands();
            raider.getComponent(MovementComponent).stop();
        }
        player.run(3);
        expect(player.ended).toMatchObject({ outcome: "lost", reason: "got-in" });
    }, 120_000);

    test("a saved match goes on with its families, goals and raids", async () => {
        player = await start();
        player.run(135, { play: playSteadily() });
        const family = group(player, "net-menders");
        expect(family.status).toBe("walking");
        const saved = await player.scene.packMatch();
        const hash = hashSimState(player.scene.world);
        const memory = player.runtime.hash();
        const goals = player.runtime.getGoals().map(({ id, done, hidden }) => [id, done, hidden]);
        player.leave();

        player = await MissionPlayer.resume(saved);
        expect(player.runtime.hash()).toBe(memory);
        expect(hashSimState(player.scene.world)).toBe(hash);
        expect(player.runtime.getGoals().map(({ id, done, hidden }) => [id, done, hidden])).toEqual(goals);
        expect(player.scene.missionHud.goals.length).toBeGreaterThan(3);
        player.run(60, { until: () => group(player, "net-menders").status === "arrived" });
        expect(group(player, "net-menders")).toMatchObject({ status: "arrived", lost: 0 });
    }, 120_000);

    test("a few raiders before a closed wall see that no way is left, blow a hole and go on", async () => {
        player = await start();
        const wall = Array.from({ length: 128 }, (_, ty) => ty).filter((ty) => player.scene.tileMap.isPassable(62, ty, "tracked"));
        player.runtime._executeAction({
            type: "spawn", side: "player1", spawns: wall.map((ty) => ({ kind: "building", type: "blast-wall", owner: "player1", tx: 62, ty }))
        }, {});
        for (const unit of player.units("containment-rifleman")) player.scene.world.removeEntity(unit); // nobody shoots at them
        player.run(1);
        const before = player.things(BuildingComponent, "blast-wall").length;
        const raid = { type: "attack-move", side: "player2", tag: "diggers", target: { tx: 99, ty: 18 } };
        player.runtime._executeAction({ type: "spawn", side: "player2", spawns: [{ kind: "unit", type: "militia-fighter", owner: "player2", tx: 50, ty: 90, count: 3, tag: "diggers" }] }, {});
        player.runtime._executeAction(raid, {});
        const isThrough = () => player.units("militia-fighter", "player2").some((unit) => player.placeOf(unit).tx > 63);
        player.run(240, { until: isThrough });
        expect(player.things(BuildingComponent, "blast-wall").length).toBeLessThan(before);
        expect(isThrough()).toBe(true);
    }, 120_000);

    test("the state hash changes with what the mission remembers", async () => {
        player = await start();
        player.run(1);
        const { world } = player.scene;
        const before = hashSimState(world);
        group(player, "bakers").lost = 1;
        expect(hashSimState(world)).not.toBe(before);
    });
});
