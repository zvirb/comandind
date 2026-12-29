/**
 * @jest-environment node
 */

import { World } from "../../ecs/World.js";
import { BuildingComponent, HealthComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { RubbleComponent } from "../../ecs/combat/BuildingDamageSystem.js";
import { TERRAIN, TileMap } from "../../map/TileMap.js";
import { VisibilityGrid } from "../../fog/VisibilityGrid.js";
import { createMatchState, addCredits, addFactionResource } from "../../game/matchState.js";
import { captureCampaignCarryOver } from "../carryOver.js";
import {
    MissionRuntime,
    MissionValidationError,
    SAMPLE_TEST_MISSION,
    applyMissionBaseDamage,
    buildMissionBriefing,
    loadMissionFile,
    spawnMissionEntities,
    startCampaignMission,
    validateMissionFile
} from "../index.js";

const T = 48;

function makeBaseWorld(width = 48, height = 48, side = "factionA") {
    const world = new World();
    const tileMap = new TileMap({ width, height, tileSize: T });
    const match = createMatchState({
        players: [
            { id: side, faction: "factionA", team: 1, colorIndex: 0 },
            { id: "factionB", faction: "factionB", team: 2, colorIndex: 1 }
        ]
    });
    const addB = (type, tx, ty, fw = 2, fh = 2, owner = side, tag = null) => {
        const e = world.createEntity();
        e.addComponent(new TransformComponent((tx + fw / 2) * T, (ty + fh / 2) * T));
        e.addComponent(new HealthComponent(500));
        const b = new BuildingComponent(type, owner, 0, owner);
        b.footprintWidth = fw * T;
        b.footprintHeight = fh * T;
        b.isHeadquarters = type === "hq" || type === "command-post";
        b.isDropoff = type === "refinery" || type === "ore-works" || b.isHeadquarters;
        b.isRadar = type === "radar" || type === "radar-station";
        b.constructing = false;
        b.constructionProgress = 1;
        if (tag) {
            e.missionTag = tag;
            b.missionTag = tag;
        }
        e.addComponent(b);
        world.refreshEntity(e);
        tileMap.setBuildingOccupancy(e.id, tx, ty, fw, fh);
        return e;
    };
    const addU = (type, tx, ty, owner = side, tag = null) => {
        const e = world.createEntity();
        e.addComponent(new TransformComponent((tx + 0.5) * T, (ty + 0.5) * T));
        e.addComponent(new HealthComponent(100));
        const u = new UnitComponent(type, owner, 0, owner);
        u.isBuilder = type === "builder" || type === "mcv";
        if (tag) {
            e.missionTag = tag;
            u.missionTag = tag;
        }
        e.addComponent(u);
        world.refreshEntity(e);
        return e;
    };
    return { world, tileMap, match, addB, addU };
}

function baseMission(overrides = {}) {
    return {
        id: "test-mission",
        title: "Test Mission",
        faction: "factionA",
        missionNumber: 2,
        briefing: { summary: "Hold the perimeter." },
        goals: [{ id: "g1", type: "destroy", title: "Clear outpost", targetTag: "target" }],
        ...overrides
    };
}

describe("CM03 mission files, validation, base damage, goals, and events", () => {
    test("validates schema and cross-field rules", () => {
        expect(validateMissionFile(SAMPLE_TEST_MISSION).valid).toBe(true);
        expect(validateMissionFile(JSON.stringify(SAMPLE_TEST_MISSION)).valid).toBe(true);

        // Missing required fields
        expect(validateMissionFile({ id: "bad" }).valid).toBe(false);
        // Unknown top-level field
        expect(validateMissionFile(baseMission({ bogus: true })).valid).toBe(false);
        // Bad goal type
        expect(validateMissionFile(baseMission({
            goals: [{ id: "g1", type: "fly", title: "Invalid" }]
        })).valid).toBe(false);
        // Invalid healthShare (must be strictly between 0 and 1)
        expect(validateMissionFile(baseMission({
            baseDamage: { damaged: [{ buildingType: "power", healthShare: 1 }] }
        })).valid).toBe(false);
        expect(validateMissionFile(baseMission({
            baseDamage: { damaged: [{ buildingType: "power", healthShare: 0 }] }
        })).valid).toBe(false);
        // goal-done referencing unknown goalId
        expect(validateMissionFile(baseMission({
            events: [{
                id: "e1",
                trigger: { type: "goal-done", goalId: "does-not-exist" },
                actions: [{ type: "message", text: "Hi" }]
            }]
        })).valid).toBe(false);
        // loadMissionFile throws MissionValidationError
        expect(() => loadMissionFile({ id: "nope" })).toThrow(MissionValidationError);
    });

    test("survivability check refuses missions that leave no way to build unless allowNoBase or replaced", () => {
        // Destroying HQ without builder/replacement HQ is refused statically
        expect(validateMissionFile(baseMission({
            baseDamage: { destroyed: [{ buildingType: "hq" }] }
        })).valid).toBe(false);

        // Destroying 1950s HQ role (command-post) without replacement is refused
        expect(validateMissionFile(baseMission({
            baseDamage: { destroyed: [{ buildingType: "command-post" }] }
        })).valid).toBe(false);

        // Accepted when replacements gives a builder
        expect(validateMissionFile(baseMission({
            baseDamage: {
                destroyed: [{ buildingType: "hq" }],
                replacements: [{ kind: "unit", type: "builder", tx: 10, ty: 10 }]
            }
        })).valid).toBe(true);

        // Accepted when replacements gives a replacement HQ
        expect(validateMissionFile(baseMission({
            baseDamage: {
                destroyed: [{ buildingType: "hq" }],
                replacements: [{ kind: "building", type: "hq", tx: 10, ty: 10 }]
            }
        })).valid).toBe(true);

        // Destroying last refinery without builder/replacement is refused statically and against 1-refinery carryOver
        expect(validateMissionFile(baseMission({
            baseDamage: { destroyed: [{ buildingType: "refinery" }] }
        })).valid).toBe(false);

        const oneRef = [
            { id: 1, type: "hq", owner: "factionA", tile: { tx: 10, ty: 10, width: 5, height: 5 } },
            { id: 2, type: "refinery", owner: "factionA", tile: { tx: 20, ty: 10, width: 4, height: 4 } }
        ];
        expect(validateMissionFile(baseMission({
            baseDamage: { destroyed: [{ buildingType: "refinery", count: 1 }] }
        }), { standingBuildings: oneRef }).valid).toBe(false);

        // Accepted against 2-refinery carryOver when only 1 is destroyed
        const twoRefs = [
            ...oneRef,
            { id: 3, type: "refinery", owner: "factionA", tile: { tx: 28, ty: 10, width: 4, height: 4 } }
        ];
        expect(validateMissionFile(baseMission({
            baseDamage: { destroyed: [{ buildingType: "refinery", count: 1 }] }
        }), { standingBuildings: twoRefs }).valid).toBe(true);

        // Area rule wiping out HQ is refused against standing base
        expect(validateMissionFile(baseMission({
            baseDamage: { destroyed: [{ area: { x: 8, y: 8, width: 10, height: 10 } }] }
        }), { standingBuildings: oneRef }).valid).toBe(false);

        // Squad-only mission with allowNoBase: true is accepted
        expect(validateMissionFile(baseMission({
            allowNoBase: true,
            baseDamage: { destroyed: [{ buildingType: "hq" }, { buildingType: "refinery" }] }
        })).valid).toBe(true);
    });

    test("sample test mission destroys one named building to rubble, damages two with C07 states, and reports losses in briefing", () => {
        const { world, tileMap, addB } = makeBaseWorld();
        addB("hq", 18, 18, 5, 5);
        const radar = addB("radar", 12, 18, 2, 2);
        const pAdv = addB("power-adv", 12, 12, 2, 2);
        const pDirty = addB("power", 24, 12, 2, 2);
        const factory = addB("factory", 20, 26, 4, 4);

        const losses = applyMissionBaseDamage({ world, tileMap, mission: SAMPLE_TEST_MISSION });
        expect(losses.destroyed).toHaveLength(1);
        expect(losses.destroyed[0].buildingType).toBe("radar");
        expect(losses.damaged).toHaveLength(2);

        // Radar is gone, its occupancy is cleared, and permanent rubble stands in its place
        expect(world.entities.has(radar)).toBe(false);
        expect(tileMap.getBuildingAt(12, 18)).toBe(0);
        const rubbles = Array.from(world.entities).filter((e) => e.getComponent(RubbleComponent));
        expect(rubbles).toHaveLength(1);
        expect(rubbles[0].getComponent(RubbleComponent).buildingType).toBe("radar");
        expect(rubbles[0].getComponent(RubbleComponent).durationMs).toBe(0);

        // Damaged buildings carry C07 states, smoking, and burning flags
        expect(pAdv.getComponent(HealthComponent).currentHealth).toBe(250);
        expect(pAdv.getComponent(BuildingComponent).damageState).toBe("damaged");
        expect(pAdv.getComponent(BuildingComponent).smoking).toBe(true);
        expect(pAdv.getComponent(BuildingComponent).burning).toBe(false);

        expect(pDirty.getComponent(HealthComponent).currentHealth).toBe(100);
        expect(pDirty.getComponent(BuildingComponent).damageState).toBe("critical");
        expect(pDirty.getComponent(BuildingComponent).smoking).toBe(true);
        expect(pDirty.getComponent(BuildingComponent).burning).toBe(true);

        // Unmentioned factory stays intact
        expect(factory.getComponent(HealthComponent).currentHealth).toBe(500);
        expect(factory.getComponent(BuildingComponent).damageState ?? "intact").toBe("intact");
        expect(Boolean(factory.getComponent(BuildingComponent).smoking)).toBe(false);
        expect(Boolean(factory.getComponent(BuildingComponent).burning)).toBe(false);

        // Briefing loss report mentions destroyed and damaged buildings
        const briefing = buildMissionBriefing(SAMPLE_TEST_MISSION, losses);
        expect(briefing.lossSummary).toMatch(/Radar Centre/i);
        expect(briefing.lossSummary).toMatch(/Clean Power Plant \(50%\)/i);
        expect(briefing.lossSummary).toMatch(/Power Plant \(20%\)/i);
        expect(briefing.fullText).toContain(briefing.lossSummary);
    });

    test("area selector and seeded count selector pick buildings deterministically", () => {
        const runOnce = (seed) => {
            const { world, tileMap, addB } = makeBaseWorld();
            addB("hq", 2, 2, 5, 5);
            const t1 = addB("turret", 12, 12, 1, 1);
            const t2 = addB("turret", 14, 12, 1, 1);
            const t3 = addB("turret", 16, 12, 1, 1);
            const far = addB("turret", 35, 35, 1, 1);
            const slotOf = new Map([[t1.id, 0], [t2.id, 1], [t3.id, 2]]);
            const m = baseMission({
                baseDamage: {
                    seed,
                    destroyed: [{ buildingType: "turret", area: { x: 10, y: 10, width: 10, height: 10 }, count: 2 }]
                }
            });
            const res = applyMissionBaseDamage({ world, tileMap, mission: m });
            expect(world.entities.has(far)).toBe(true);
            return {
                slots: res.destroyed.map((d) => slotOf.get(d.id)),
                survivors: [t1, t2, t3].filter((t) => world.entities.has(t)).map((t) => slotOf.get(t.id))
            };
        };
        const a = runOnce(42);
        const b = runOnce(42);
        expect(a.slots).toHaveLength(2);
        expect(a).toEqual(b);
    });

    test("evaluates all 5 goal types: destroy, hold, capture, gather, bring", () => {
        // 1. destroy
        {
            const { world, tileMap, match, addU } = makeBaseWorld();
            const target = addU("scout", 20, 20, "factionB", "boss");
            const m = baseMission({
                goals: [{ id: "d1", type: "destroy", title: "Destroy scout", targetTag: "boss" }]
            });
            const rt = new MissionRuntime(m, { world, match, tileMap });
            expect(rt.update(1).status).toBe("active");
            target.active = false;
            expect(rt.update(1).status).toBe("won");
        }
        // 2. hold
        {
            const { world, tileMap, match, addU } = makeBaseWorld();
            addU("main-tank", 10, 10, "factionA");
            const m = baseMission({
                goals: [{ id: "h1", type: "hold", title: "Hold ridge", area: { x: 8, y: 8, width: 6, height: 6 }, durationSeconds: 5 }]
            });
            const rt = new MissionRuntime(m, { world, match, tileMap });
            expect(rt.update(3).status).toBe("active");
            expect(rt.getGoalState("h1").holdSeconds).toBe(3);
            expect(rt.update(2).status).toBe("won");
        }
        // 3. capture
        {
            const { world, tileMap, match, addB } = makeBaseWorld();
            const bldg = addB("radar", 15, 15, 2, 2, "factionB", "post");
            const m = baseMission({
                goals: [{ id: "c1", type: "capture", title: "Capture post", targetTag: "post" }]
            });
            const rt = new MissionRuntime(m, { world, match, tileMap });
            expect(rt.update(1).status).toBe("active");
            bldg.getComponent(BuildingComponent).playerId = "factionA";
            bldg.getComponent(BuildingComponent).faction = "factionA";
            expect(rt.update(1).status).toBe("won");
        }
        // 4. gather
        {
            const { world, tileMap, match } = makeBaseWorld();
            const m = baseMission({
                goals: [{ id: "ga1", type: "gather", title: "Gather crystal", resource: "crystal", amount: 50 }]
            });
            const rt = new MissionRuntime(m, { world, match, tileMap });
            expect(rt.update(1).status).toBe("active");
            addFactionResource(match, "factionA", "crystal", 50);
            expect(rt.update(1).status).toBe("won");
        }
        // 5. bring
        {
            const { world, tileMap, match, addU } = makeBaseWorld();
            const courier = addU("apc", 4, 4, "factionA", "courier");
            const m = baseMission({
                goals: [{ id: "b1", type: "bring", title: "Bring courier", targetTag: "courier", area: { x: 20, y: 20, width: 4, height: 4 } }]
            });
            const rt = new MissionRuntime(m, { world, match, tileMap });
            expect(rt.update(1).status).toBe("active");
            const tr = courier.getComponent(TransformComponent);
            tr.x = 21.5 * T;
            tr.y = 21.5 * T;
            expect(rt.update(1).status).toBe("won");
        }
    });

    test("fires timer, enter-area, and goal-done events (keeping mission active when revealing a follow-up goal)", () => {
        const { world, tileMap, match, addU } = makeBaseWorld();
        const vis = new VisibilityGrid(48, 48);
        const scout = addU("scout", 2, 2, "factionA", "recon");
        const messages = [];
        const m = baseMission({
            goals: [
                { id: "reach-ridge", type: "bring", title: "Reach ridge", targetTag: "recon", area: { x: 10, y: 10, width: 4, height: 4 } },
                { id: "clear-post", type: "destroy", title: "Clear ambush", targetTag: "ambush", hidden: true }
            ],
            events: [
                {
                    id: "ev-timer",
                    trigger: { type: "timer", atSeconds: 5 },
                    actions: [
                        { type: "message", speaker: "HQ", text: "Move to the ridge." },
                        { type: "add-resources", resources: { credits: 250, steel: 15 } }
                    ]
                },
                {
                    id: "ev-enter",
                    trigger: { type: "enter-area", area: { x: 10, y: 10, width: 4, height: 4 }, side: "factionA" },
                    actions: [
                        { type: "reveal-area", area: { x: 18, y: 18, width: 4, height: 4 } }
                    ]
                },
                {
                    id: "ev-goal",
                    trigger: { type: "goal-done", goalId: "reach-ridge" },
                    actions: [
                        { type: "reveal-goal", goalId: "clear-post" },
                        { type: "spawn", spawns: [{ kind: "unit", type: "rifle", owner: "factionB", tx: 20, ty: 20, tag: "ambush" }] }
                    ]
                }
            ]
        });
        const rt = new MissionRuntime(m, {
            world,
            match,
            tileMap,
            visibilityGrid: vis,
            onMessage: (msg) => messages.push(msg)
        });

        expect(rt.update(5).status).toBe("active");
        expect(messages).toHaveLength(1);
        expect(match.credits.factionA).toBeGreaterThanOrEqual(250);

        // Move scout into area -> triggers enter-area (reveal-area), completes reach-ridge,
        // triggers goal-done (reveal-goal + spawn ambush) BEFORE victory check -> still active!
        const tr = scout.getComponent(TransformComponent);
        tr.x = 11.5 * T;
        tr.y = 11.5 * T;
        expect(rt.update(1).status).toBe("active");
        expect(vis.isTileExplored("factionA", 19, 19)).toBe(true);
        expect(rt.getGoalState("clear-post").hidden).toBe(false);

        // Eliminate spawned ambush unit -> mission won
        const ambush = Array.from(world.entities).find((e) => e.missionTag === "ambush");
        expect(ambush).toBeDefined();
        ambush.active = false;
        expect(rt.update(1).status).toBe("won");
    });

    test("startCampaignMission chains CM01 carry-over, CM03 base damage/briefing, CM02 growMap (64->128), and victory", () => {
        const prev = makeBaseWorld(64, 64, "factionA");
        prev.addB("hq", 20, 20, 5, 5);
        prev.addB("radar", 14, 20, 2, 2);
        prev.addB("power-adv", 14, 14, 2, 2);
        prev.addB("power", 26, 14, 2, 2);
        addCredits(prev.match, "factionA", 400);
        const vis = new VisibilityGrid(64, 64);
        vis.getPlayerLayer("factionA").revealAll();
        const carry = captureCampaignCarryOver({
            world: prev.world,
            match: prev.match,
            tileMap: prev.tileMap,
            visibilityGrid: vis,
            playerSide: "factionA",
            playerFaction: "factionA"
        });

        const nextWorld = new World();
        const nextMatch = createMatchState({
            players: [
                { id: "factionA", faction: "factionA", team: 1, colorIndex: 0 },
                { id: "factionB", faction: "factionB", team: 2, colorIndex: 1 }
            ]
        });
        const grownGround = new TileMap({ width: 128, height: 128, tileSize: T });
        grownGround.terrain.fill(TERRAIN.GROUND);

        const mission = {
            ...SAMPLE_TEST_MISSION,
            grow: { direction: "northeast", ground: grownGround },
            spawns: [{ kind: "unit", type: "scout", owner: "factionB", tx: 96, ty: 24, tag: "enemy-spotter" }]
        };

        const started = startCampaignMission({
            mission,
            carryOver: carry,
            world: nextWorld,
            match: nextMatch,
            ground: grownGround,
            playerSide: "factionA"
        });

        expect(started.tileMap.width).toBe(128);
        expect(started.tileMap.height).toBe(128);
        expect(started.shift.dx).toBe(0);
        expect(started.shift.dy).toBe(64);
        expect(started.losses.destroyed).toHaveLength(1);
        expect(started.losses.damaged).toHaveLength(2);
        expect(started.briefing.lossSummary).toMatch(/Radar Centre/i);

        // Rubble shifted cleanly with the northeast growth
        const rubbles = Array.from(nextWorld.entities).filter((e) => e.getComponent(RubbleComponent));
        expect(rubbles).toHaveLength(1);
        expect(Math.round(rubbles[0].getComponent(TransformComponent).y / T)).toBe(21 + 64);

        // Old ground explored; new northeast corner unexplored
        expect(started.visibilityGrid.isTileExplored("factionA", 20, 20 + 64)).toBe(true);
        expect(started.visibilityGrid.isTileExplored("factionA", 110, 10)).toBe(false);

        // Kill spawned target -> mission won
        expect(started.runtime.update(1).status).toBe("active");
        const spotter = Array.from(nextWorld.entities).find((e) => e.missionTag === "enemy-spotter");
        expect(spotter).toBeDefined();
        spotter.active = false;
        expect(started.runtime.update(1).status).toBe("won");

        // Also sanity-check spawnMissionEntities export
        const extra = spawnMissionEntities([{ kind: "unit", type: "rifle", owner: "factionA", tx: 10, ty: 80 }], {
            world: nextWorld,
            tileMap: started.tileMap
        });
        expect(extra).toHaveLength(1);
    });
});
