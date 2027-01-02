/** The parts of UN 4 in the real match, one at a time (CM23). */

import { MissionPlayer, loadMissionData } from "../../../../tests/helpers/missionPlayer.js";
import { COMMAND_TYPES } from "../../../core/CommandSystem.js";
import { BuildingComponent, HealthComponent } from "../../../ecs/index.js";
import { LinePostComponent } from "../../../ecs/economy/NetworkLines.js";
import { resolveMissionForDifficulty } from "../../campaignDifficulty.js";
import { checkMissionRules } from "../../missionRulesChecker.js";
import { loadMissionFile } from "../../missionFile.js";
import { buildMissionFile, buildMissionMap } from "../index.js";

const YOU = "player1";
const RAILWAY = "player4";
const DOME = { x: 540.5 * 48, y: 392.5 * 48 };

let player;
afterEach(() => {
    player?.leave();
    player = null;
});
const start = async () => {
    player = await MissionPlayer.start({ campaignId: "un", missionNumber: 4, difficulty: "easy" });
    return player;
};
const act = (action) => player.runtime._executeAction(action, {});
const station = () => player.things(BuildingComponent, "station-one", "player3")[0];
const gun = () => player.standing("railway-siege-gun")[0];
const addGun = () => act({ type: "spawn", side: YOU, spawns: [{ kind: "building", type: "railway-siege-gun", owner: YOU, tx: 472, ty: 466 }] });
const shell = () => player.order(COMMAND_TYPES.DEFENCE_ORDER, { entityIds: [gun().id], order: "bombard", ...DOME });
/** Nobody disturbs the shot: it is a few seconds before the dome opens, and a plane is over the lookout. */
function almostFour() {
    for (const event of player.runtime.mission.events) if (event.trigger.type === "timer") event.trigger.atSeconds = 1e6;
    player.send("move", player.units("spotter-plane").slice(0, 1), 530, 401);
    player.run(45);
    player.runtime.powerRingFinale.chargeSeconds = player.runtime.powerRingFinale.fullLoadAtSeconds - 2;
}

test("the mission keeps the rules on every level", async () => {
    const { rules } = await loadMissionData();
    const mission = loadMissionFile(buildMissionFile("un", 4));
    for (const level of ["easy", "normal", "hard", "brutal"]) {
        expect(checkMissionRules(resolveMissionForDifficulty(mission, level, { rules, playerSide: YOU }), { playerSide: YOU }).violations).toEqual([]);
    }
});

test("the map is the same every time", () => {
    const map = buildMissionMap({ id: "un-4" });
    expect(map.terrain).toHaveLength(1024);
    expect(buildMissionMap({ id: "un-4" })).toEqual(map);
});

describe("in a match", () => {
    test("the causeway crosses the old sea, and the track lies on it without a goods train of its own", async () => {
        await start();
        player.run(1);
        const { tileMap } = player.scene;
        for (let ty = 500; ty <= 690; ty++) expect(`${ty} ${tileMap.isPassable(480, ty, "tracked")}`).toBe(`${ty} true`);
        expect(tileMap.isPassable(440, 590, "tracked")).toBe(false);
        const posts = player.things(BuildingComponent, "rail", RAILWAY);
        expect(posts.length).toBeGreaterThan(60);
        expect(posts.every((post) => post.getComponent(LinePostComponent)?.kind === "railway")).toBe(true);
        player.run(20);
        expect(player.units("train", RAILWAY)).toHaveLength(0);
    }, 120_000);

    test("a train waits before crystals on its track, and goes on when they are burnt", async () => {
        await start();
        act({ type: "grow-crystal", tiles: [{ tx: 480, ty: 670 }, { tx: 481, ty: 670 }] });
        act({ type: "start-convoy", convoyId: "supply-train" });
        player.run(25);
        const [train] = player.units("train", RAILWAY);
        const { ty } = player.placeOf(train);
        expect(ty).toBeGreaterThan(671);
        player.run(5);
        expect(player.placeOf(train).ty).toBeCloseTo(ty, 1);
        player.scene.world.chemicalResidueSystem.burnCrystalArea(480.5 * 48, 670.5 * 48, 3, 1e6);
        player.run(8);
        expect(player.placeOf(train).ty).toBeLessThan(ty - 5);
    }, 120_000);

    test("burners stay at the crystals that they were sent to, also after a walk", async () => {
        await start();
        act({ type: "grow-crystal", tiles: [{ tx: 480, ty: 520 }, { tx: 481, ty: 520 }, { tx: 480, ty: 521 }] });
        const burners = player.units("crystal-burner");
        player.send("move", burners, 477, 500);
        player.run(12);
        player.order(COMMAND_TYPES.HARVEST, { entityIds: burners.map(({ id }) => id), x: 480.5 * 48, y: 520.5 * 48 });
        player.run(60);
        expect(player.crystalsNear(480, 520, 4)).toBe(0);
    }, 120_000);

    test("a Splinter missile hits the camp, and wastes no dart on the sleepers", async () => {
        await start();
        player.run(1);
        const rails = player.things(BuildingComponent, "rail", RAILWAY).length;
        const strength = () => [...player.units(), ...player.buildings()].reduce((sum, entity) => sum + entity.getComponent(HealthComponent).currentHealth, 0);
        const before = strength();
        act({ type: "splinter-strike", side: "player3", target: { tx: 476, ty: 462 } });
        player.run(40);
        expect(player.things(BuildingComponent, "rail", RAILWAY)).toHaveLength(rails);
        expect(strength()).toBeLessThan(before);
    }, 120_000);

    test("only the shell through the open dome counts, and then the mission is won", async () => {
        await start();
        addGun();
        almostFour();
        shell();
        player.run(30);
        expect(station().getComponent(HealthComponent).currentHealth).toBe(station().getComponent(HealthComponent).maxHealth);
        expect(player.runtime.powerRingFinale.unObjectiveResolved).toBe(false);
        player.run(100, { until: (p) => p.goal("dome").done });
        expect(player.goal("dome").done).toBe(true);
    }, 120_000);

    test("the dome shuts again: whoever holds fire too long has lost", async () => {
        await start();
        addGun();
        almostFour();
        player.order(COMMAND_TYPES.DEFENCE_ORDER, { entityIds: player.standing("railway-siege-gun").map(({ id }) => id), order: "hold_fire" });
        player.run(200, { until: () => Boolean(player.ended) });
        expect(player.goal("dome").failed).toBe(true);
        expect(player.ended).toMatchObject({ outcome: "lost", reason: "dome-closed" });
    }, 120_000);
});
