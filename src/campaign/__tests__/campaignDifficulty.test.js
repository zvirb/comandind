/** @jest-environment node */
/**
 * Unit and deterministic 64x64 headless simulation tests for CM13:
 * Campaign difficulty scaling (Easy, Normal, Hard, Brutal), rules.json table,
 * partial difficultyOverrides, fair AI except Brutal, save/defeat switching,
 * won-difficulty persistence, and 300s enemy-unit escalation across all 4 levels.
 */

import fs from "node:fs";
import path from "node:path";
import {
    CAMPAIGN_DIFFICULTY_IDS,
    SAMPLE_TEST_MISSION,
    loadCampaignContinue,
    buildCampaignLaunchParams,
    loadCampaignMissionStart,
    loadCampaignProgress,
    recordCampaignDefeat,
    recordCampaignVictory,
    resetCampaignStore,
    resolveCampaignDifficultyNumbers,
    resolveMissionForDifficulty,
    resolveStartingResourcesForDifficulty,
    saveCampaignActiveMatch,
    saveCampaignMissionStart,
    setCampaignDifficulty,
    startCampaignMission,
    validateMissionFile
} from "../index.js";
import { getDifficultyProfile } from "../../ai/difficulty/AIDifficulty.js";
import { SkirmishMatchAI } from "../../ai/SkirmishMatchAI.js";
import { CommandSystem } from "../../core/CommandSystem.js";
import { DEFAULT_SIM_TICK_HZ } from "../../core/GameLoop.js";
import { normalizeDefinitions } from "../../data/gameData.js";
import { BuildingComponent, HealthComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { BaseBuildingSystem } from "../../ecs/building/BaseBuildingSystem.js";
import { resolveWarheads } from "../../ecs/combat/damage.js";
import { resolveWeapons } from "../../ecs/combat/weapons.js";
import { EntityFactory } from "../../ecs/EntityFactory.js";
import { World } from "../../ecs/World.js";
import { createMatchState, getFactionResources } from "../../game/matchState.js";
import { TileMap } from "../../map/TileMap.js";

function readJson(name) {
    return JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "public/assets/data", name), "utf8"));
}

function loadRealGameData() {
    const rawUnits = readJson("units.json");
    const rawBuildings = readJson("buildings.json");
    const rawWeapons = readJson("weapons.json");
    const rawWarheads = readJson("warheads.json");
    const rawArmour = readJson("armour.json");
    const rawFactions = readJson("factions.json");
    const rules = readJson("rules.json");
    const buildOrders = readJson("buildOrders.json");

    const warheads = normalizeDefinitions(rawWarheads);
    const weapons = resolveWarheads(normalizeDefinitions(rawWeapons), warheads);
    const armour = normalizeDefinitions(rawArmour);
    const factions = normalizeDefinitions(rawFactions);
    const units = resolveWeapons(normalizeDefinitions(rawUnits), weapons);
    const buildings = resolveWeapons(normalizeDefinitions(rawBuildings), weapons);

    return {
        units,
        buildings,
        weapons,
        warheads,
        armour,
        factions,
        rules,
        buildOrders,
        getWeaponInfo: (id) => weapons.get(id) || null,
        getArmourInfo: (id) => armour.get(id) || null,
        getUnitInfo: (id) => units.get(id) || null,
        getBuildingInfo: (id) => buildings.get(id) || null,
        getResourceInfo: (id) => rules.resources?.[id] || { id: id || "crystal" },
        getAvailableUnits: () => [...units.values()],
        getAvailableBuildings: () => [...buildings.values()],
        getFactionColor: (factionId) => factions.get(factionId)?.color || "#888888",
        getTileSize: () => rules.tileSize || 32
    };
}

function createMemoryStorage() {
    const map = new Map();
    return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => { map.set(k, String(v)); },
        removeItem: (k) => { map.delete(k); }
    };
}

function countUnitsForSide(world, side) {
    let count = 0;
    for (const entity of world.entities) {
        if (!entity?.active || entity.destroyed) continue;
        const unit = entity.getComponent(UnitComponent);
        if (!unit || (unit.playerId ?? unit.faction) !== side) continue;
        const hp = entity.getComponent(HealthComponent);
        if (hp?.isDead || (hp && hp.currentHealth <= 0)) continue;
        count++;
    }
    return count;
}

describe("Campaign difficulty resolution and rules table (CM13)", () => {
    const gameData = loadRealGameData();
    const { rules } = gameData;

    test("rules.json defines Easy, Normal, Hard and Brutal tables and SAMPLE_TEST_MISSION validates", () => {
        expect(rules.campaign?.difficulty).toBeDefined();
        for (const level of CAMPAIGN_DIFFICULTY_IDS) {
            const entry = rules.campaign.difficulty[level];
            expect(entry).toBeDefined();
            expect(entry.attackSizeMultiplier).toBeGreaterThan(0);
            expect(entry.attackTimeMultiplier).toBeGreaterThan(0);
            expect(entry.timeLimitMultiplier).toBeGreaterThan(0);
            expect(entry.startingResourcesMultiplier).toBeGreaterThan(0);
        }
        expect(validateMissionFile(SAMPLE_TEST_MISSION).valid).toBe(true);
    });

    test("scales waves, timing and starting goods from rules.json while keeping story, goals and unit stats identical", () => {
        const baselineRifle = JSON.parse(JSON.stringify(gameData.units.get("rifle")));
        const baselineTank = JSON.parse(JSON.stringify(gameData.units.get("light-tank")));

        const results = {};
        for (const level of CAMPAIGN_DIFFICULTY_IDS) {
            const resolved = resolveMissionForDifficulty(SAMPLE_TEST_MISSION, level, { rules, playerSide: "player1" });
            const startRes = resolveStartingResourcesForDifficulty({
                baseStartingResources: rules.startingResources,
                mission: SAMPLE_TEST_MISSION,
                difficulty: level,
                rules
            });
            results[level] = { resolved, startRes };

            // Story text, goals and messages are unchanged.
            expect(resolved.briefing).toEqual(SAMPLE_TEST_MISSION.briefing);
            expect(resolved.goals).toEqual(SAMPLE_TEST_MISSION.goals);
            const msgAction = resolved.events.find((e) => e.id === "barrage-warning").actions[0];
            expect(msgAction.text).toBe(SAMPLE_TEST_MISSION.events[0].actions[0].text);

            // Unit stats are never altered.
            expect(gameData.units.get("rifle")).toEqual(baselineRifle);
            expect(gameData.units.get("light-tank")).toEqual(baselineTank);

            // AI stays fair on Easy/Normal/Hard and only cheats on Brutal.
            const profile = getDifficultyProfile(level);
            if (level === "brutal") {
                expect(profile.cheats).toBe(true);
                expect(profile.bonusResourcesPerSecond).toBeGreaterThan(0);
            } else {
                expect(profile.cheats).toBe(false);
                expect(profile.bonusResourcesPerSecond).toBe(0);
            }
        }

        const wave1At = (lvl) => results[lvl].resolved.events.find((e) => e.id === "ridge-raider-wave-1").trigger.atSeconds;
        const wave1Count = (lvl) => results[lvl].resolved.events.find((e) => e.id === "ridge-raider-wave-1").actions[0].spawns[0].count;
        const wave2TankCount = (lvl) => results[lvl].resolved.events.find((e) => e.id === "ridge-raider-wave-2").actions[0].spawns[1].count;

        expect(wave1At("easy")).toBeGreaterThan(wave1At("normal"));
        expect(wave1At("normal")).toBeGreaterThan(wave1At("hard"));
        expect(wave1At("hard")).toBeGreaterThan(wave1At("brutal"));

        expect(wave1Count("easy")).toBeLessThan(wave1Count("normal"));
        expect(wave1Count("normal")).toBeLessThan(wave1Count("hard"));
        expect(wave1Count("hard")).toBeLessThan(wave1Count("brutal"));

        expect(wave2TankCount("easy")).toBeLessThanOrEqual(wave2TankCount("normal"));
        expect(wave2TankCount("normal")).toBeLessThanOrEqual(wave2TankCount("hard"));
        expect(wave2TankCount("hard")).toBeLessThan(wave2TankCount("brutal"));

        expect(results.easy.startRes.concrete).toBeGreaterThan(results.normal.startRes.concrete);
        expect(results.normal.startRes.concrete).toBeGreaterThan(results.hard.startRes.concrete);
        expect(results.hard.startRes.concrete).toBeGreaterThan(results.brutal.startRes.concrete);
    });

    test("supports partial per-mission difficultyOverrides falling back to rules.json", () => {
        const custom = {
            ...SAMPLE_TEST_MISSION,
            timeLimitSeconds: 600,
            difficultyOverrides: {
                hard: {
                    timeLimitSeconds: 420,
                    events: {
                        "ridge-raider-wave-1": { atSeconds: 95, count: 7 }
                    }
                }
            }
        };
        expect(validateMissionFile(custom).valid).toBe(true);

        const nums = resolveCampaignDifficultyNumbers(custom, "hard", rules);
        expect(nums.attackSizeMultiplier).toBe(rules.campaign.difficulty.hard.attackSizeMultiplier);
        expect(nums.startingResourcesMultiplier).toBe(rules.campaign.difficulty.hard.startingResourcesMultiplier);
        expect(nums.timeLimitSeconds).toBe(420);

        const resolved = resolveMissionForDifficulty(custom, "hard", { rules, playerSide: "player1" });
        const wave1 = resolved.events.find((e) => e.id === "ridge-raider-wave-1");
        const wave2 = resolved.events.find((e) => e.id === "ridge-raider-wave-2");
        expect(wave1.trigger.atSeconds).toBe(95);
        expect(wave1.actions[0].spawns[0].count).toBe(7);
        // Wave 2 falls back to shared rules.json multiplier.
        expect(wave2.trigger.atSeconds).toBe(Math.round(240 * rules.campaign.difficulty.hard.attackTimeMultiplier));
        expect(resolved.timeLimitSeconds).toBe(420);
    });

    test("campaignStore persists difficulty, rebuilds auto-snapshots on switch, and records wonDifficultyByMission", async () => {
        const storage = createMemoryStorage();
        const fallbackMap = new Map();
        const opts = { storage, idb: null, fallbackMap };
        await resetCampaignStore(opts);

        setCampaignDifficulty({ campaignId: "un", difficulty: "hard" }, opts);
        expect(loadCampaignProgress(opts).campaigns.un.difficulty).toBe("hard");

        const autoSnap = JSON.stringify({
            meta: { params: { campaign: { campaignId: "un", missionNumber: 1, difficulty: "hard" }, players: [{ id: "player2", isHuman: false, type: "hard", aiDifficulty: "hard" }] } }
        });
        await saveCampaignMissionStart({
            campaignId: "un",
            missionNumber: 1,
            savedMatch: autoSnap,
            difficulty: "hard",
            isAutoSnapshot: true
        }, opts);

        // Switching difficulty after defeat drops the auto-snapshot so M1 restarts freshly on Easy.
        await saveCampaignActiveMatch({
            campaignId: "un",
            missionNumber: 1,
            payload: "{\"active\":true}",
            difficulty: "hard",
            playTimeMs: 45000
        }, opts);
        await recordCampaignDefeat({ campaignId: "un", missionNumber: 1 }, opts);

        const restartLaunch = await loadCampaignMissionStart({
            campaignId: "un",
            missionNumber: 1,
            difficulty: "easy",
            rules
        }, opts);
        expect(restartLaunch.campaign.difficulty).toBe("easy");
        expect(restartLaunch.campaign.mode).toBe("fresh-start");
        expect(restartLaunch.savedMatch).toBeNull();
        // The script leads the enemy of UN 1, so the level scales the mission and no computer player.
        expect(restartLaunch.mission.resolvedDifficulty).toBe("easy");
        expect(restartLaunch.players.find((p) => !p.isHuman)).toMatchObject({ type: "script" });
        const frontLaunch = buildCampaignLaunchParams({ campaignId: "front", missionNumber: 1, difficulty: "easy", rules });
        expect(frontLaunch.players.find((p) => !p.isHuman).aiDifficulty).toBe("easy");

        // Winning M1 on Easy records Easy; changing to Brutal for M2 carries over cleanly.
        await recordCampaignVictory({ campaignId: "un", missionNumber: 1, carryOver: "{\"carry\":1}", difficulty: "easy" }, opts);
        const afterWin = loadCampaignProgress(opts);
        expect(afterWin.campaigns.un.wonDifficultyByMission[1]).toBe("easy");
        expect(afterWin.campaigns.un.unlockedMission).toBe(2);

        const m2Launch = await loadCampaignMissionStart({
            campaignId: "un",
            missionNumber: 2,
            difficulty: "brutal",
            rules
        }, opts);
        expect(m2Launch.campaign.difficulty).toBe("brutal");
        expect(m2Launch.campaign.mode).toBe("carry-start");

        // Manual non-auto save keeps snapshot and patches AI difficulty on switch.
        await saveCampaignMissionStart({
            campaignId: "un",
            missionNumber: 1,
            savedMatch: JSON.stringify({
                meta: { params: { campaign: { campaignId: "un", missionNumber: 1, difficulty: "easy" }, players: [{ id: "player2", isHuman: false, type: "easy", aiDifficulty: "easy" }] } }
            }),
            difficulty: "easy",
            isAutoSnapshot: false,
            overwrite: true
        }, opts);
        const replayLaunch = await loadCampaignMissionStart({
            campaignId: "un",
            missionNumber: 1,
            difficulty: "normal",
            rules
        }, opts);
        expect(replayLaunch.campaign.mode).toBe("saved-start");
        expect(JSON.parse(replayLaunch.savedMatch).meta.params.players[0].aiDifficulty).toBe("normal");
        expect(loadCampaignProgress(opts).campaigns.un.unlockedMission).toBe(2);

        // Continue preserves the active save's recorded difficulty.
        await saveCampaignActiveMatch({
            campaignId: "un",
            missionNumber: 2,
            payload: "{\"active\":2}",
            difficulty: "brutal"
        }, opts);
        const cont = await loadCampaignContinue({ campaignId: "un", difficulty: "easy", rules }, opts);
        expect(cont.campaign.mode).toBe("continue");
        expect(cont.campaign.difficulty).toBe("brutal");
    });

    test("MissionRuntime emits advance wave warnings and enforces scaled timeLimitSeconds defeat", () => {
        const world = new World({ seed: 42 });
        const tileMap = new TileMap({ width: 64, height: 64, tileSize: 32 });
        const match = createMatchState({
            startingResources: gameData.rules.startingResources,
            players: [
                { id: "player1", faction: "factionA", isHuman: true, team: "1" },
                { id: "player2", faction: "factionB", isHuman: false, aiDifficulty: "hard", team: "2" }
            ]
        });
        const entityFactory = new EntityFactory(world, gameData, null);
        const warnings = [];
        const timedMission = {
            ...SAMPLE_TEST_MISSION,
            timeLimitSeconds: 200
        };
        const hq = world.createEntity();
        hq.addComponent(new TransformComponent(18 * 32, 18 * 32));
        hq.addComponent(new BuildingComponent("hq", "factionA", 0, "player1", "1", 0));
        hq.addComponent(new HealthComponent(1000, 1000));

        const { runtime } = startCampaignMission({
            mission: timedMission,
            world,
            match,
            tileMap,
            entityFactory,
            buildingDefs: gameData.buildings,
            unitDefs: gameData.units,
            rules: gameData.rules,
            playerSide: "player1",
            difficulty: "hard",
            onMessage: (m) => warnings.push(m)
        });

        const wave1 = runtime.mission.events.find((e) => e.id === "ridge-raider-wave-1");
        const warnAt = wave1.trigger.atSeconds - wave1.warningSeconds;
        runtime.update(warnAt + 0.5);
        expect(warnings.some((m) => m.text.includes("sixty seconds out"))).toBe(true);

        const expectedLimit = Math.round(200 * rules.campaign.difficulty.hard.timeLimitMultiplier);
        const end = runtime.update(expectedLimit);
        expect(end.status).toBe("lost");
        expect(end.reason).toBe("time-limit");
        world.destroy();
    });

    test("runs SAMPLE_TEST_MISSION across all 4 levels on a 64x64 map for 300s with SkirmishMatchAI", () => {
        const dtSec = 1 / DEFAULT_SIM_TICK_HZ;
        const checkpoints = [0, 60, 120, 180, 240, 300];
        const rows = {};
        const aiBonuses = {};
        const playerStartConcrete = {};

        for (const level of CAMPAIGN_DIFFICULTY_IDS) {
            const world = new World({ seed: 1954 });
            const tileMap = new TileMap({ width: 64, height: 64, tileSize: 32 });
            const players = [
                { id: "player1", faction: "factionA", type: "human", isHuman: true, team: "1", colorIndex: 0 },
                { id: "player2", faction: "factionB", type: level, isHuman: false, aiDifficulty: level, team: "2", colorIndex: 1 }
            ];
            const match = createMatchState({
                startingCredits: rules.startingCredits,
                startingResources: rules.startingResources,
                players
            });
            const scaledPlayer = resolveStartingResourcesForDifficulty({
                baseStartingResources: rules.startingResources,
                mission: SAMPLE_TEST_MISSION,
                difficulty: level,
                rules
            });
            match.resources.player1 = { ...match.resources.player1, ...scaledPlayer };
            playerStartConcrete[level] = match.resources.player1.concrete;

            const entityFactory = new EntityFactory(world, gameData, null);
            const commandSystem = new CommandSystem({ defaultPlayerId: "player1" });
            const baseSystem = new BaseBuildingSystem(world, {
                match,
                tileMap,
                entityFactory,
                buildingDefs: gameData.buildings,
                unitDefs: gameData.units,
                rules
            });
            world.match = match;
            world.players = players;

            // Place a minimal player HQ so enemy attack-move waves have a base anchor.
            const hq = world.createEntity();
            hq.addComponent(new TransformComponent(18 * 32, 18 * 32));
            hq.addComponent(new BuildingComponent("hq", "factionA", 0, "player1", "1", 0));
            hq.addComponent(new HealthComponent(1000, 1000));

            const { runtime } = startCampaignMission({
                mission: SAMPLE_TEST_MISSION,
                world,
                match,
                tileMap,
                entityFactory,
                commandSystem,
                buildingDefs: gameData.buildings,
                unitDefs: gameData.units,
                rules,
                playerSide: "player1",
                difficulty: level
            });

            const skirmishAI = new SkirmishMatchAI({
                world,
                match,
                commandSystem,
                baseSystem,
                tileMap,
                players,
                humanPlayerId: "player1",
                humanPlayerFaction: "factionA",
                seed: 1954,
                buildOrders: gameData.buildOrders,
                applyStartingBonus: true
            });

            const aiStartConcrete = getFactionResources(match, "player2").concrete;
            const waveEvents = runtime.mission.events.filter((e) => e.id.startsWith("ridge-raider-wave"));
            const counts = {};
            counts[0] = countUnitsForSide(world, "player2");

            const totalTicks = 300 * DEFAULT_SIM_TICK_HZ;
            for (let tick = 1; tick <= totalTicks; tick++) {
                skirmishAI.update(dtSec, { tick });
                runtime.update(dtSec);
                world.simTimeMs += dtSec * 1000;
                world.tick = tick;
                const sec = tick / DEFAULT_SIM_TICK_HZ;
                if (checkpoints.includes(sec)) {
                    counts[sec] = countUnitsForSide(world, "player2");
                }
            }
            const aiEndConcrete = getFactionResources(match, "player2").concrete;
            aiBonuses[level] = Number((aiEndConcrete - aiStartConcrete).toFixed(1));
            rows[level] = {
                counts,
                wave1At: waveEvents[0].trigger.atSeconds,
                wave2At: waveEvents[1].trigger.atSeconds
            };
            skirmishAI.destroy();
            world.destroy();
        }

        const header = "| Difficulty | Player concrete | AI bonus concrete (300s) | Wave 1 / Wave 2 (s) | 0s | 60s | 120s | 180s | 240s | 300s |";
        const sep = "| --- | ---: | ---: | :---: | ---: | ---: | ---: | ---: | ---: | ---: |";
        const lines = CAMPAIGN_DIFFICULTY_IDS.map((lvl) => {
            const c = rows[lvl].counts;
            return `| ${lvl} | ${playerStartConcrete[lvl]} | ${aiBonuses[lvl]} | ${rows[lvl].wave1At}s / ${rows[lvl].wave2At}s | ${c[0]} | ${c[60]} | ${c[120]} | ${c[180]} | ${c[240]} | ${c[300]} |`;
        });
        process.stdout.write(`${["", "### CM13 Enemy Units Over Time (SAMPLE_TEST_MISSION, 64x64, 300s)", header, sep, ...lines, ""].join("\n")}\n`);

        expect(rows.easy.wave1At).toBeGreaterThan(rows.normal.wave1At);
        expect(rows.normal.wave1At).toBeGreaterThan(rows.hard.wave1At);
        expect(rows.hard.wave1At).toBeGreaterThan(rows.brutal.wave1At);

        expect(rows.easy.counts[300]).toBeLessThan(rows.normal.counts[300]);
        expect(rows.normal.counts[300]).toBeLessThan(rows.hard.counts[300]);
        expect(rows.hard.counts[300]).toBeLessThan(rows.brutal.counts[300]);

        expect(aiBonuses.easy).toBe(0);
        expect(aiBonuses.normal).toBe(0);
        expect(aiBonuses.hard).toBe(0);
        expect(aiBonuses.brutal).toBeGreaterThan(0);
    });
});
