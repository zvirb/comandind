/** @jest-environment node */
/**
 * Unit tests for CM14: docs/gameplay/mission-rules.md checker, sample &
 * starter mission validation, MissionRuntime finish-choice / autosaves /
 * delayAfterWarning, and repeat-loss defeat aid in campaignStore.
 */

import fs from "node:fs";
import path from "node:path";
import {
    CAMPAIGNS_1950,
    MissionRuntime,
    SAMPLE_TEST_MISSION,
    buildStarterMissionFile,
    checkMissionRules,
    getCampaignDefeatAid,
    getLowerCampaignDifficulty,
    loadCampaignProgress,
    recordCampaignDefeat,
    recordCampaignVictory,
    resetCampaignStore,
    setCampaignDifficulty
} from "../index.js";
import { createMatchState } from "../../game/matchState.js";
import { BuildingComponent, HealthComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { World } from "../../ecs/World.js";
import { TileMap } from "../../map/TileMap.js";

function createMemoryStorage() {
    const map = new Map();
    return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => { map.set(k, String(v)); },
        removeItem: (k) => { map.delete(k); }
    };
}

function goodMission(overrides = {}) {
    return {
        id: "cm14-good-mission",
        campaignId: "un",
        era: "1950",
        faction: "factionA",
        missionNumber: 2,
        title: "Ridge Test",
        introduces: ["radar-station"],
        autosaveOnGoal: true,
        confirmBeforeFinish: true,
        allowSaveAnytime: true,
        briefing: {
            summary: "Hold the ridge approach and destroy the enemy listening post."
        },
        spawns: [
            { kind: "unit", type: "scout", owner: "player2", tx: 40, ty: 16, tag: "target-post" }
        ],
        goals: [
            {
                id: "clear-post",
                type: "destroy",
                title: "Clear listening post",
                what: "Destroy the enemy listening post on the east ridge.",
                where: "East ridge overlook (40, 16).",
                why: "Stops the rival artillery spotting your base.",
                approaches: [
                    "Push up the paved road with tanks",
                    "Flank along the dry wadi with infantry"
                ],
                hint: "Bring anti-infantry escort and hit the ridge from the dry wadi if the road is mined.",
                targetTag: "target-post"
            }
        ],
        events: [
            {
                id: "wave-1",
                trigger: { type: "timer", atSeconds: 180 },
                warningSeconds: 60,
                warningMessage: "Enemy patrol spotted moving toward the south road — sixty seconds out.",
                actions: [
                    {
                        type: "spawn",
                        side: "player2",
                        spawns: [
                            { kind: "unit", type: "rifle", owner: "player2", tx: 42, ty: 20, count: 2, tag: "wave-1" }
                        ]
                    },
                    {
                        type: "attack-move",
                        side: "player2",
                        tag: "wave-1",
                        target: { tx: 16, ty: 16 }
                    }
                ]
            }
        ],
        ...overrides
    };
}

function rulesOf(result) {
    return result.violations.map((v) => v.rule);
}

describe("CM14 mission rules checker", () => {
    test("passes SAMPLE_TEST_MISSION, all 12 starter campaign missions, and any JSON under public/assets/data/missions", () => {
        const sampleRes = checkMissionRules(SAMPLE_TEST_MISSION);
        expect(sampleRes.valid).toBe(true);
        expect(sampleRes.violations).toEqual([]);

        for (const campaign of CAMPAIGNS_1950) {
            for (let m = 1; m <= 4; m++) {
                const mission = buildStarterMissionFile(campaign.id, m);
                const res = checkMissionRules(mission);
                expect(res.violations).toEqual([]);
                expect(res.valid).toBe(true);
            }
        }

        const missionsDir = path.resolve(process.cwd(), "public/assets/data/missions");
        if (fs.existsSync(missionsDir)) {
            for (const file of fs.readdirSync(missionsDir).filter((f) => f.endsWith(".json"))) {
                const raw = fs.readFileSync(path.join(missionsDir, file), "utf8");
                const res = checkMissionRules(raw);
                expect({ file, violations: res.violations }).toEqual({ file, violations: [] });
            }
        }
    });

    test("fails on every broken rule sample with the expected rule ID", () => {
        // 1. attack-warning: short warning, missing message, atSeconds < warningSeconds, un-delayed area ambush
        expect(rulesOf(checkMissionRules(goodMission({
            events: [{
                id: "short-warn",
                trigger: { type: "timer", atSeconds: 180 },
                warningSeconds: 20,
                warningMessage: "Incoming right now!",
                actions: [{ type: "attack-move", side: "player2", target: { tx: 10, ty: 10 } }]
            }]
        })))).toContain("attack-warning");

        expect(rulesOf(checkMissionRules(goodMission({
            events: [{
                id: "no-msg",
                trigger: { type: "timer", atSeconds: 180 },
                warningSeconds: 60,
                actions: [{ type: "attack-move", side: "player2", target: { tx: 10, ty: 10 } }]
            }]
        })))).toContain("attack-warning");

        expect(rulesOf(checkMissionRules(goodMission({
            events: [{
                id: "early-timer",
                trigger: { type: "timer", atSeconds: 45 },
                warningSeconds: 60,
                warningMessage: "Patrol moving in from the east ridge.",
                actions: [{ type: "attack-move", side: "player2", target: { tx: 10, ty: 10 } }]
            }]
        })))).toContain("attack-warning");

        expect(rulesOf(checkMissionRules(goodMission({
            events: [{
                id: "ambush-no-delay",
                trigger: { type: "enter-area", area: { x: 10, y: 10, width: 4, height: 4 } },
                warningSeconds: 60,
                warningMessage: "Ambush unit spotted ahead in the canyon.",
                actions: [{ type: "attack-move", side: "player2", target: { tx: 10, ty: 10 } }]
            }]
        })))).toContain("attack-warning");

        // 2. goal-text-and-place: missing what/where/why and dangling targetTag
        expect(rulesOf(checkMissionRules(goodMission({
            goals: [{
                id: "missing-fields",
                type: "destroy",
                title: "Clear post",
                approaches: ["Approach one road", "Approach two ridge"],
                hint: "Use artillery from the south ridge first.",
                targetTag: "non-existent-tag"
            }]
        })))).toContain("goal-text-and-place");

        // 3. goal-two-ways: single or duplicate approaches
        expect(rulesOf(checkMissionRules(goodMission({
            goals: [{
                ...goodMission().goals[0],
                approaches: ["Main road push", "main road push"]
            }]
        })))).toContain("goal-two-ways");

        // 4. saves: autosaveOnGoal false or allowSaveAnytime false
        expect(rulesOf(checkMissionRules(goodMission({ autosaveOnGoal: false })))).toContain("saves");
        expect(rulesOf(checkMissionRules(goodMission({ allowSaveAnytime: false })))).toContain("saves");

        // 5. finish-choice: confirmBeforeFinish false when base stays
        expect(rulesOf(checkMissionRules(goodMission({ confirmBeforeFinish: false })))).toContain("finish-choice");

        // 6. loss-hint: missing hint on main goal and mission
        const noHintGoal = { ...goodMission().goals[0] };
        delete noHintGoal.hint;
        expect(rulesOf(checkMissionRules(goodMission({ goals: [noHintGoal] })))).toContain("loss-hint");

        // 7. new-things-count: 0 or 3 items in introduces
        expect(rulesOf(checkMissionRules(goodMission({ introduces: [] })))).toContain("new-things-count");
        expect(rulesOf(checkMissionRules(goodMission({ introduces: ["a", "b", "c"] })))).toContain("new-things-count");

        // 8. try-before-needed: attack at 75s < 120s, and mid-mission unlock < 60s before attack
        expect(rulesOf(checkMissionRules(goodMission({
            events: [{
                id: "too-soon",
                trigger: { type: "timer", atSeconds: 75 },
                warningSeconds: 60,
                warningMessage: "Raiders moving along the east pass.",
                actions: [{ type: "attack-move", side: "player2", target: { tx: 10, ty: 10 } }]
            }]
        })))).toContain("try-before-needed");

        expect(rulesOf(checkMissionRules(goodMission({
            events: [
                {
                    id: "unlock-radar",
                    trigger: { type: "timer", atSeconds: 150 },
                    unlocks: ["radar-station"],
                    actions: [{ type: "message", speaker: "HQ", text: "Radar station is now ready to test." }]
                },
                {
                    id: "attack-too-close-to-unlock",
                    trigger: { type: "timer", atSeconds: 180 },
                    warningSeconds: 60,
                    warningMessage: "Enemy patrol moving toward the south road — sixty seconds out.",
                    actions: [{ type: "attack-move", side: "player2", target: { tx: 10, ty: 10 } }]
                }
            ]
        })))).toContain("try-before-needed");
    });

    test("MissionRuntime supports requireFinishChoice, lookAfterBaseFirst, autosaves, and delayAfterWarning", () => {
        const world = new World({ seed: 7 });
        const tileMap = new TileMap({ width: 64, height: 64, tileSize: 32 });
        const match = createMatchState({
            players: [
                { id: "player1", faction: "factionA", isHuman: true, team: "1" },
                { id: "player2", faction: "factionB", isHuman: false, team: "2" }
            ]
        });

        const target = world.createEntity();
        target.missionTag = "target-post";
        target.addComponent(new TransformComponent(40 * 32, 16 * 32));
        target.addComponent(new UnitComponent("scout", "factionB", "player2"));
        target.addComponent(new HealthComponent(100, 100));

        const hq = world.createEntity();
        hq.addComponent(new TransformComponent(16 * 32, 16 * 32));
        hq.addComponent(new BuildingComponent("hq", "factionA", 0, "player1", "1", 0));
        hq.addComponent(new HealthComponent(1000, 1000));

        const autosaves = [];
        const messages = [];
        let finishPrompts = 0;

        const mission = goodMission({
            timeLimitSeconds: 100,
            goals: [
                {
                    ...goodMission().goals[0],
                    id: "step-1"
                },
                {
                    id: "step-2",
                    type: "destroy",
                    title: "Hold follow-up",
                    what: "Clear the hidden ambush scout.",
                    where: "East canyon.",
                    why: "Keep the pass open.",
                    approaches: ["Armour push", "Infantry flank"],
                    hint: "Wait for the sixty second warning before advancing.",
                    targetTag: "delayed-scout",
                    hidden: true
                }
            ],
            events: [
                {
                    id: "goal-ambush",
                    trigger: { type: "goal-done", goalId: "step-1" },
                    warningSeconds: 60,
                    warningMessage: "Delayed patrol arriving in sixty seconds.",
                    delayAfterWarning: true,
                    actions: [
                        { type: "reveal-goal", goalId: "step-2" },
                        {
                            type: "spawn",
                            side: "player2",
                            spawns: [{ kind: "unit", type: "scout", owner: "player2", tx: 30, ty: 16, tag: "delayed-scout" }]
                        }
                    ]
                }
            ]
        });

        const runtime = new MissionRuntime(mission, {
            world,
            match,
            tileMap,
            playerSide: "player1",
            requireFinishChoice: true,
            onAutosave: (entry) => autosaves.push(entry),
            onMessage: (m) => messages.push(m),
            onFinishPrompt: () => { finishPrompts++; }
        });

        // Destroying step-1 triggers autosave and delays goal-ambush warning by 60s instead of spawning immediately.
        target.active = false;
        const afterStep1 = runtime.update(1);
        expect(afterStep1.status).toBe("active");
        expect(finishPrompts).toBe(0);
        expect(autosaves.some((a) => a.kind === "goal-complete" && a.goalId === "step-1")).toBe(true);
        expect(messages.some((m) => m.text.includes("Delayed patrol"))).toBe(true);
        expect(runtime.pendingDelayedEvents.has("goal-ambush")).toBe(true);

        // After 65s warning window, delayed spawn fires & reveals hidden step-2 with an autosave.
        const afterWarning = runtime.update(65);
        expect(afterWarning.status).toBe("active");
        expect(runtime.getGoalState("step-2").hidden).toBe(false);
        expect(autosaves.some((a) => a.kind === "goal-revealed" && a.goalId === "step-2")).toBe(true);

        // Clear step-2 -> awaiting-finish prompt (does not end by itself).
        const delayed = [...world.entities].find((e) => e.missionTag === "delayed-scout");
        delayed.active = false;
        expect(runtime.update(1).status).toBe("awaiting-finish");
        expect(finishPrompts).toBe(1);

        // Player chooses Look after my base first: stays open past timeLimitSeconds (100s).
        runtime.lookAfterBaseFirst();
        const duringBaseCare = runtime.update(50);
        expect(duringBaseCare.status).toBe("awaiting-finish");
        expect(duringBaseCare.lookingAfterBase).toBe(true);

        const finalRes = runtime.finishNow();
        expect(finalRes.status).toBe("won");
        expect(finalRes.reason).toBe("goals-complete");
        world.destroy();
    });

    test("campaignStore tracks repeat losses at same place, offers hint + lower level after 2 losses, and clears on win", async () => {
        const storage = createMemoryStorage();
        const fallbackMap = new Map();
        const opts = { storage, idb: null, fallbackMap };
        await resetCampaignStore(opts);
        setCampaignDifficulty({ campaignId: "un", difficulty: "hard" }, opts);

        expect(getLowerCampaignDifficulty("brutal")).toBe("hard");
        expect(getLowerCampaignDifficulty("hard")).toBe("normal");
        expect(getLowerCampaignDifficulty("normal")).toBe("easy");
        expect(getLowerCampaignDifficulty("easy")).toBeNull();

        await recordCampaignDefeat({ campaignId: "un", missionNumber: 2, placeKey: "clear-spotter" }, opts);
        const after1 = getCampaignDefeatAid(loadCampaignProgress(opts), {
            campaignId: "un",
            missionNumber: 2,
            placeKey: "clear-spotter",
            mission: SAMPLE_TEST_MISSION
        });
        expect(after1.lossesAtPlace).toBe(1);
        expect(after1.showAid).toBe(false);

        await recordCampaignDefeat({ campaignId: "un", missionNumber: 2, placeKey: "clear-spotter" }, opts);
        const after2 = getCampaignDefeatAid(loadCampaignProgress(opts), {
            campaignId: "un",
            missionNumber: 2,
            placeKey: "clear-spotter",
            mission: SAMPLE_TEST_MISSION
        });
        expect(after2.lossesAtPlace).toBe(2);
        expect(after2.showAid).toBe(true);
        expect(after2.hint).toContain("Repair the two damaged power plants");
        expect(after2.lowerDifficulty).toBe("normal");

        await recordCampaignVictory({ campaignId: "un", missionNumber: 2, difficulty: "normal" }, opts);
        expect(loadCampaignProgress(opts).campaigns.un.lossCountsByPlace).toEqual({});
    });
});
