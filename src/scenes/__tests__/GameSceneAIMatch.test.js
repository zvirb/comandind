/**
 * A computer player in a real match without drawing (AI18): it builds, trains and
 * attacks by itself, beats a player who does nothing (AI42), and keeps growing
 * over 20 minutes (AI41). One map is played here; more with
 * `AI_SEEDS=1,2,3,4,5 npx jest GameSceneAIMatch`, and with `AI_LAYOUT=natural`
 * on land without a mirror (M41).
 */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { Camera } from "../../core/Camera.js";
import { resolveForFaction } from "../../data/gameData.js";
import { BuildingComponent, FuelComponent, UnitComponent } from "../../ecs/index.js";
import { getFactionResources } from "../../game/matchState.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { GameScene } from "../GameScene.js";

const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
const STEP = 1 / 15;
const MILESTONE_SECONDS = 600;
const LIMIT_SECONDS = 1200;
// Roads over natural land take their time; the mirrored map has one straight through the middle
// On ten maps the slowest win came after 739 s. Without U87 it was 840 s, and one map had no win in 1,100 s
const BEATEN_SECONDS = process.env.AI_LAYOUT === "natural" ? 900 : 780;
const MAX_STRANDED_SECONDS = 120;
const MAX_UNUSED_INCOME_MINUTES = 5;
// Diesel and crystal arrive in lumps, so what lies in store is the average of the last five minutes, not of one moment
const STORE_SECONDS = 300;
const TRACKED_RESOURCES = ["food", "concrete", "steel", "diesel", "copper", "crystal"];
const FACTIONS = ["factionA", "factionB", "factionC"];
const SEEDS = (process.env.AI_SEEDS || "5,7").split(",").map(Number);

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
    const mapData = await createCompetitiveGenerator(2, { seed, layout: process.env.AI_LAYOUT }).generateMap({ seed });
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

test.each(SEEDS)("map %i: the computer player grows over 20 minutes, attacks within 10, beats an idle player within 13, and keeps vehicles fuelled", async (seed) => {
    const faction = FACTIONS[(seed + 2) % 3];
    await startMatch(seed, faction, FACTIONS[(seed + 3) % 3]);
    const orders = jest.spyOn(scene.commandSystem, "enqueue");
    const aiPlayerId = scene.skirmishAI.controllers[0].playerId;
    const isAi = (comp) => (comp?.playerId ?? comp?.faction) === aiPlayerId;

    const mineId = resolveForFaction("mobile-mine", "units", faction, gameData.units) || "mobile-mine";
    const count = () => {
        const counts = { fighting: 0, supplyTrucks: 0, mines: 0, hqs: 0, buildingKinds: 0 };
        const standingKinds = new Set();
        const strandedIds = new Set();
        for (const entity of scene.world.entities) {
            if (!entity.active || entity.destroyed) continue;
            const building = entity.getComponent(BuildingComponent);
            const unit = entity.getComponent(UnitComponent);
            if (isAi(building)) {
                counts[building.buildingType] = (counts[building.buildingType] || 0) + 1;
                standingKinds.add(building.buildingType);
                if (building.isHeadquarters || building.buildingType === "hq") counts.hqs++;
            }
            if (isAi(unit)) {
                if (gameData.units.get(unit.unitType)?.weapon) counts.fighting++;
                if (unit.unitType === "supply-truck") counts.supplyTrucks++;
                if (unit.unitType === mineId) counts.mines++;
                if (entity.getComponent(FuelComponent)?.stranded) strandedIds.add(entity.id);
            }
        }
        counts.buildingKinds = standingKinds.size;
        return { counts, standingKinds, strandedIds };
    };
    const attacks = () => orders.mock.calls.filter(([type, , by]) => type === "attack" && by.playerId === aiPlayerId);
    const readStock = () => {
        const stock = getFactionResources(scene.match, aiPlayerId) || {};
        return Object.fromEntries(TRACKED_RESOURCES.map((res) => [res, Number(stock[res]) || 0]));
    };

    // The match goes on after the idle player has lost, for fuel and 20-minute growth checks.
    let isBeaten = false;
    let beatenAt = Infinity;
    scene.endMatch = (outcome) => {
        if (outcome === "lost") {
            isBeaten = true;
            scene.checkMatchOutcome = () => null;
        }
    };

    const prevStock = readStock();
    const earned = Object.fromEntries(TRACKED_RESOURCES.map((res) => [res, 0]));
    const maxStock = { ...prevStock };
    const meanStock = Object.fromEntries(TRACKED_RESOURCES.map((res) => [res, 0]));
    const everBuiltKinds = new Set();
    const aiStepTimesMs = [];
    const factoryId = resolveForFaction("factory", "buildings", faction, gameData.buildings) || "factory";
    let milestoneCounts = null;
    const strandedSeconds = new Map();
    let maxStrandedSeconds = 0;

    const tStart = Date.now();
    for (let seconds = 1; seconds <= LIMIT_SECONDS; seconds++) {
        const tSec0 = Date.now();
        for (let i = 0; i < 15; i++) scene.update(STEP);
        aiStepTimesMs.push((Date.now() - tSec0) / 15);
        if (isBeaten) beatenAt = Math.min(beatenAt, seconds);
        const curStock = readStock();
        for (const res of TRACKED_RESOURCES) {
            if (curStock[res] > prevStock[res]) earned[res] += curStock[res] - prevStock[res];
            if (curStock[res] > maxStock[res]) maxStock[res] = curStock[res];
            if (seconds > LIMIT_SECONDS - STORE_SECONDS) meanStock[res] += curStock[res] / STORE_SECONDS;
            prevStock[res] = curStock[res];
        }
        const { counts, standingKinds, strandedIds } = count();
        for (const kind of standingKinds) everBuiltKinds.add(kind);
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
    }
    const wallMs = Date.now() - tStart;
    const finalState = count();
    const finalStock = readStock();
    const minutes = LIMIT_SECONDS / 60;
    const unusedMinutes = {};
    for (const res of TRACKED_RESOURCES) {
        const ratePerMin = earned[res] / minutes;
        if (earned[res] >= 25 && ratePerMin > 0) {
            unusedMinutes[res] = Number((meanStock[res] / ratePerMin).toFixed(2));
        }
    }
    const sorted = [...aiStepTimesMs].sort((a, b) => a - b);
    const avgMs = sorted.reduce((s, v) => s + v, 0) / Math.max(1, sorted.length);
    const p95Ms = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] || 0;
    const reportPath = process.env.AI_REPORT_PATH;
    if (reportPath) {
        const existing = fs.existsSync(reportPath) ? JSON.parse(fs.readFileSync(reportPath, "utf8")) : {};
        existing[`seed_${seed}`] = {
            faction,
            wallMs: Math.round(wallMs),
            avgStepMs: Number(avgMs.toFixed(3)),
            p95StepMs: Number(p95Ms.toFixed(3)),
            beatenAt,
            everBuiltKinds: [...everBuiltKinds].sort(),
            standingKinds: [...finalState.standingKinds].sort(),
            counts: finalState.counts,
            milestoneCounts,
            maxStrandedSeconds,
            earned,
            finalStock,
            meanStock,
            maxStock,
            unusedMinutes
        };
        fs.writeFileSync(reportPath, JSON.stringify(existing, null, 2));
    }

    expect(Math.round(scene.world.simTimeMs / 1000)).toBeGreaterThanOrEqual(LIMIT_SECONDS);
    expect(milestoneCounts).not.toBeNull();
    expect(milestoneCounts[factoryId]).toBe(1);
    expect(milestoneCounts.fighting).toBeGreaterThanOrEqual(8);
    expect(attacks().length).toBeGreaterThan(0);
    const barracksId = resolveForFaction("barracks", "buildings", faction, gameData.buildings) || "barracks";
    const refineryId = resolveForFaction("refinery", "buildings", faction, gameData.buildings) || "refinery";
    expect(milestoneCounts).toMatchObject({ [barracksId]: 1, [refineryId]: 1 }); // none of them twice
    expect(beatenAt).toBeLessThanOrEqual(BEATEN_SECONDS);
    expect(maxStrandedSeconds).toBeLessThanOrEqual(MAX_STRANDED_SECONDS);

    // AI41: 20-minute growth gate
    const guns = ["turret", "aa-site"].reduce((n, role) =>
        n + (finalState.counts[resolveForFaction(role, "buildings", faction, gameData.buildings) || role] || 0), 0);
    expect(everBuiltKinds.size).toBeGreaterThanOrEqual(10);
    expect(guns).toBeGreaterThanOrEqual(3);
    expect(finalState.counts.mines >= 4 || finalState.counts.hqs >= 2).toBe(true);
    for (const [res, mins] of Object.entries(unusedMinutes)) {
        expect({ res, mins }).toEqual({ res, mins: expect.any(Number) });
        expect(mins).toBeLessThanOrEqual(MAX_UNUSED_INCOME_MINUTES);
    }
}, 420000);
