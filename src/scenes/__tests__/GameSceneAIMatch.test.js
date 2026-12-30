/**
 * A computer player in a real match without drawing (AI18, AI41, AI42): it builds,
 * grows across tech/defences/mines/bases, trains and attacks by itself, and beats a
 * player who does nothing. Two maps play here by default; more with
 * `AI_SEEDS=5,6,7 npx jest GameSceneAIMatch`.
 */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { Camera } from "../../core/Camera.js";
import { resolveForFaction } from "../../data/gameData.js";
import { COMMAND_TYPES } from "../../core/CommandSystem.js";
import { BuildingComponent, FuelComponent, HealthComponent, UnitComponent } from "../../ecs/index.js";
import { MobileMineComponent } from "../../ecs/economy/MobileMineSystem.js";
import { basesOf } from "../../game/baseStocks.js";
import { getFactionResources } from "../../game/matchState.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { GameScene } from "../GameScene.js";

const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
const STEP = 1 / 15;
const MILESTONE_SECONDS = 600;
const LIMIT_SECONDS = 1200;
const BEATEN_SECONDS = 720;
const MAX_STRANDED_SECONDS = 120;
const MAX_UNUSED_MINUTES = 5;
const LINE_POSTS = new Set(["pipe", "pylon", "rail", "sea-cable", "sea-pipe"]);
const CORE_RES = ["food", "concrete", "steel"];
const TIER2_RES = ["diesel", "copper", "crystal"];
const ALL_ACTIVE_RES = [...CORE_RES, ...TIER2_RES];
const FACTIONS = ["factionA", "factionB", "factionC"];
const SEEDS = (process.env.AI_SEEDS || "5,6").split(",").map(Number);

let gameData;
let scene;

beforeAll(async () => {
    global.ImageData ??= document.createElement("canvas").getContext("2d").createImageData(1, 1).constructor;
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
});

afterEach(() => {
    if (scene?.world) scene.exit();
});

async function startMatch(seed, faction, human) {
    const mapData = await createCompetitiveGenerator(2, { seed }).generateMap({ seed });
    const stage = new PIXI.Container();
    scene = new GameScene({}, {
        application: {
            stage, view: document.createElement("canvas"), renderer: { render: jest.fn() },
            layers: { terrain: new PIXI.Container() }, addToLayer: jest.fn()
        },
        camera: new Camera(stage, 800, 600),
        inputHandler: { on: jest.fn(), off: jest.fn(), isAlive: () => true, getMousePosition: () => ({ x: 0, y: 0 }) },
        gameData,
        textureAtlasManager: null
    });
    scene.enter({
        mapData, seed, playerFaction: human,
        players: [{ faction: human, isHuman: true }, { faction, isHuman: false, aiDifficulty: "normal" }]
    });
}

test.each(SEEDS)("map %i: AI opens, beats idle player within 12m, fuels vehicles, and grows over 20m (AI41)", async (seed) => {
    const faction = FACTIONS[(seed + 2) % 3];
    await startMatch(seed, faction, FACTIONS[(seed + 3) % 3]);
    const orders = jest.spyOn(scene.commandSystem, "enqueue");
    const aiPlayerId = scene.skirmishAI.controllers[0].playerId;

    // Separate trade inflows/outflows from genuine earned income (matching balanceHarness.js).
    const tradeIn = Object.fromEntries(ALL_ACTIVE_RES.map((r) => [r, 0]));
    const tradeOut = Object.fromEntries(ALL_ACTIVE_RES.map((r) => [r, 0]));
    const earned = Object.fromEntries(ALL_ACTIVE_RES.map((r) => [r, 0]));
    const prevStock = { ...getFactionResources(scene.match, aiPlayerId) };
    const origProcessTick = scene.commandSystem.processTick.bind(scene.commandSystem);
    scene.commandSystem.processTick = (tick, ctx) => {
        const results = origProcessTick(tick, ctx);
        for (const res of results || []) {
            if (!res?.ok || res.playerId !== aiPlayerId) continue;
            if (res.type === COMMAND_TYPES.TRADE_RESOURCES && res.details) {
                const { giveType, receiveType, required, ratio, amount } = res.details;
                const giveAmt = Number(required) || Number(ratio) || 4;
                const recvAmt = Number(amount) || 1;
                if (giveType in tradeOut) tradeOut[giveType] += giveAmt;
                if (receiveType in tradeIn) tradeIn[receiveType] += recvAmt;
            }
        }
        return results;
    };

    const seenKinds = new Set();
    const count = () => {
        const counts = { fighting: 0, supplyTrucks: 0, guns: 0, mines: 0, yards: 0 };
        const strandedIds = new Set();
        for (const entity of scene.world.entities) {
            if (!entity.active || entity.destroyed || entity.getComponent(HealthComponent)?.isDead) continue;
            const building = entity.getComponent(BuildingComponent);
            const unit = entity.getComponent(UnitComponent);
            if (building && (building.playerId ?? building.faction) === aiPlayerId) {
                counts[building.buildingType] = (counts[building.buildingType] || 0) + 1;
                if (!LINE_POSTS.has(building.buildingType)) seenKinds.add(building.buildingType);
                if (["turret", "aa-site"].some((role) => building.buildingType === (resolveForFaction(role, "buildings", faction, gameData.buildings) || role))) counts.guns++;
                if (building.buildingType === "hq") counts.yards++;
            }
            if (unit && (unit.playerId ?? unit.faction) === aiPlayerId) {
                if (gameData.units.get(unit.unitType)?.weapon) counts.fighting++;
                if (unit.unitType === "supply-truck") counts.supplyTrucks++;
                const mine = entity.getComponent(MobileMineComponent);
                if (mine && mine.unitType !== "oil-rig") counts.mines++;
                if (entity.getComponent(FuelComponent)?.stranded) strandedIds.add(entity.id);
            }
        }
        return { counts, strandedIds };
    };
    const attacks = () => orders.mock.calls.filter(([type, , by]) => type === "attack" && by.playerId === aiPlayerId);

    // The match goes on after the idle player has lost, for fuel and 20-minute growth.
    let isBeaten = false;
    let beatenAt = Infinity;
    scene.endMatch = (outcome) => { isBeaten = outcome === "lost"; };

    const factoryId = resolveForFaction("factory", "buildings", faction, gameData.buildings) || "factory";
    let milestoneCounts = null;
    const strandedSeconds = new Map();
    let maxStrandedSeconds = 0;

    for (let seconds = 1; seconds <= LIMIT_SECONDS; seconds++) {
        for (let i = 0; i < 15; i++) scene.update(STEP);
        if (isBeaten) beatenAt = Math.min(beatenAt, seconds);
        const { counts, strandedIds } = count();
        if (!milestoneCounts && seconds <= MILESTONE_SECONDS && counts[factoryId] && counts.fighting >= 8 && attacks().length > 0) {
            milestoneCounts = counts;
        }
        for (const [id] of strandedSeconds) {
            if (!strandedIds.has(id) || counts.supplyTrucks === 0) strandedSeconds.delete(id);
        }
        if (counts.supplyTrucks > 0) {
            for (const id of strandedIds) {
                const next = (strandedSeconds.get(id) || 0) + 1;
                strandedSeconds.set(id, next);
                if (next > maxStrandedSeconds) maxStrandedSeconds = next;
            }
        }
        if (seconds % 10 === 0) {
            const cur = getFactionResources(scene.match, aiPlayerId);
            for (const r of ALL_ACTIVE_RES) {
                const c = Number(cur[r]) || 0;
                const d = c - (Number(prevStock[r]) || 0) - tradeIn[r] + tradeOut[r];
                if (d > 0) earned[r] += d;
                prevStock[r] = c;
                tradeIn[r] = 0;
                tradeOut[r] = 0;
            }
        }
    }

    const finalCounts = count().counts;
    const baseCount = Math.max(basesOf(scene.match, aiPlayerId).length, finalCounts.yards);
    const tier = scene.base.currentTierOf(aiPlayerId);
    const finalStock = getFactionResources(scene.match, aiPlayerId);
    const unusedMinutes = {};
    for (const r of ALL_ACTIVE_RES) {
        const ratePerMin = earned[r] / (LIMIT_SECONDS / 60);
        unusedMinutes[r] = ratePerMin > 0 ? Number(((finalStock[r] || 0) / ratePerMin).toFixed(2)) : 0;
    }

    const standingKinds = Object.fromEntries(
        Object.entries(finalCounts).filter(([k]) => !["fighting", "supplyTrucks", "guns", "mines", "yards"].includes(k) && !LINE_POSTS.has(k))
    );
    if (process.env.VERBOSE_TESTS) {
        const tr = scene.base.researchOf(aiPlayerId);
        // eslint-disable-next-line no-console
        console.log(JSON.stringify({
            seed,
            faction,
            tier,
            research: tr ? { tier: tr.tier, pct: Math.round((tr.progressMs / tr.buildTimeMs) * 100), paused: tr.paused, missing: tr.missingResource } : null,
            seenKinds: [...seenKinds].sort(),
            seenKindCount: seenKinds.size,
            standingKinds,
            guns: finalCounts.guns,
            mines: finalCounts.mines,
            yards: finalCounts.yards,
            baseCount,
            beatenAt,
            maxStrandedSeconds,
            finalStock: Object.fromEntries(ALL_ACTIVE_RES.map((r) => [r, Math.round(finalStock[r] || 0)])),
            earned: Object.fromEntries(ALL_ACTIVE_RES.map((r) => [r, Math.round(earned[r] || 0)])),
            unusedMinutes
        }));
    }

    expect(milestoneCounts).not.toBeNull();
    expect(milestoneCounts[factoryId]).toBe(1);
    expect(milestoneCounts.fighting).toBeGreaterThanOrEqual(8);
    expect(attacks().length).toBeGreaterThan(0);
    const barracksId = resolveForFaction("barracks", "buildings", faction, gameData.buildings) || "barracks";
    const refineryId = resolveForFaction("refinery", "buildings", faction, gameData.buildings) || "refinery";
    expect(milestoneCounts).toMatchObject({ [barracksId]: 1, [refineryId]: 1 }); // none of them twice
    expect(beatenAt).toBeLessThanOrEqual(BEATEN_SECONDS);
    expect(maxStrandedSeconds).toBeLessThanOrEqual(MAX_STRANDED_SECONDS);

    // AI41 20-minute growth gate.
    expect(seenKinds.size).toBeGreaterThanOrEqual(10);
    expect(finalCounts.guns).toBeGreaterThanOrEqual(3);
    expect(finalCounts.mines >= 4 || baseCount >= 2).toBe(true);
    const totalStock = ALL_ACTIVE_RES.reduce((sum, r) => sum + (Number(finalStock[r]) || 0), 0);
    const totalEarned = ALL_ACTIVE_RES.reduce((sum, r) => sum + (Number(earned[r]) || 0), 0);
    const totalUnusedMinutes = totalEarned > 0 ? totalStock / (totalEarned / (LIMIT_SECONDS / 60)) : 0;
    expect(totalUnusedMinutes).toBeLessThanOrEqual(MAX_UNUSED_MINUTES);
    for (const r of CORE_RES) {
        expect(unusedMinutes[r]).toBeLessThanOrEqual(MAX_UNUSED_MINUTES);
    }
    if (tier >= 2) {
        for (const r of TIER2_RES) {
            if ((earned[r] || 0) >= 200) {
                expect(unusedMinutes[r]).toBeLessThanOrEqual(MAX_UNUSED_MINUTES);
            } else {
                expect(finalStock[r] || 0).toBeLessThanOrEqual(60);
            }
        }
    }
}, 360000);
