/**
 * Gate tests for AI18: live SkirmishMatchAI macro, mining, stall-recovery,
 * and 5-seed headless GameScene checks.
 */

import fs from "node:fs";
import { Camera } from "../../core/Camera.js";
import { COMMAND_TYPES } from "../../core/CommandSystem.js";
import {
    BuildingComponent,
    HealthComponent,
    MobileMineComponent,
    UnitComponent
} from "../../ecs/index.js";
import { addFactionResource, getFactionResources } from "../../game/matchState.js";
import { createStripMineSite } from "../../map/stripMines.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { GameScene } from "../../scenes/GameScene.js";

function setFactionResource(match, faction, resourceType, value) {
    const current = getFactionResources(match, faction)?.[resourceType] || 0;
    addFactionResource(match, faction, resourceType, value - current);
}

const readData = async (url) => ({
    ok: true,
    json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8"))
});

const STEP = 1 / 15;
const SEEDS = [1, 2, 3, 4, 5];
const TEN_MINUTES_STEPS = 10 * 60 * 15;

let gameData;

beforeAll(async () => {
    const pixels = document.createElement("canvas").getContext("2d").createImageData(1, 1);
    global.ImageData ??= pixels.constructor;
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
}, 30000);

function createHeadlessScene(data = gameData) {
    return new GameScene({}, {
        application: null,
        camera: new Camera(null, 800, 600),
        inputHandler: null,
        gameData: data,
        textureAtlasManager: null
    });
}

function buildFlatMap({ width = 56, height = 56, stripMines = [], spawns = null } = {}) {
    const terrain = Array.from({ length: height }, () => Array(width).fill("grass-1"));
    const defaultSpawns = [
        { x: 10, y: 28 },
        { x: width - 11, y: 28 }
    ];
    return {
        terrain,
        resources: [],
        startingPositions: spawns || defaultSpawns,
        stripMines,
        dieselSeeps: [],
        marineOilSeeps: [],
        bolideCraters: [],
        wildHerds: [],
        blossomTrees: [],
        towns: [],
        metadata: { width, height, seed: 1, climate: "temperate" }
    };
}

function enterHeadless(scene, { mapData, seed = 1, players, playerFaction = null, openingIds = null, attackThreshold = null }) {
    scene.enter({
        headless: true,
        mapData,
        seed,
        players,
        playerFaction,
        openingIds,
        attackThreshold
    });
}

function runSeconds(scene, seconds) {
    const steps = Math.round(seconds * 15);
    for (let i = 0; i < steps; i++) {
        scene.update(STEP);
    }
}

describe("SkirmishMatchAI (AI18)", () => {
    test("never orders any targetCount: 1 building twice while it is rising or standing", () => {
        const scene = createHeadlessScene();
        try {
            const mapData = buildFlatMap({
                stripMines: [
                    createStripMineSite({
                        id: "b-steel",
                        x: 38,
                        y: 4,
                        resourceType: "steel",
                        size: 12,
                        rampDirection: "south",
                        amount: 500
                    })
                ]
            });
            enterHeadless(scene, {
                mapData,
                seed: 7,
                players: [
                    { faction: "factionA", isHuman: true, aiDifficulty: null },
                    { faction: "factionB", isHuman: false, aiDifficulty: "hard" }
                ],
                playerFaction: "factionA",
                openingIds: { factionB: "fast-raider" }
            });

            const buildCommands = [];
            const origEnqueue = scene.commandSystem.enqueue.bind(scene.commandSystem);
            scene.commandSystem.enqueue = (type, payload, meta) => {
                if (type === COMMAND_TYPES.BUILD && meta?.playerId === "factionB" && payload?.category === "building") {
                    buildCommands.push(payload.itemId);
                }
                return origEnqueue(type, payload, meta);
            };

            // Give plenty of resources so the AI completes its entire opening back-to-back.
            for (const res of ["food", "concrete", "steel", "dirty-energy", "diesel", "copper"]) {
                addFactionResource(scene.match, "factionB", res, 100);
            }

            runSeconds(scene, 120);

            const counts = {};
            for (const id of buildCommands) {
                counts[id] = (counts[id] || 0) + 1;
            }
            expect(counts.power).toBe(1);
            expect(counts.refinery).toBe(1);
            expect(counts.factory).toBe(1);

            const completed = [...scene.world.entities]
                .filter((e) => e.active)
                .map((e) => e.getComponent(BuildingComponent))
                .filter((b) => b?.faction === "factionB" && !b.constructing)
                .map((b) => b.buildingType);
            expect(completed).toContain("hq");
            expect(completed).toContain("power");
            expect(completed).toContain("refinery");
            expect(completed).toContain("factory");
        } finally {
            scene.exit();
        }
    });

    test("chooses the solid seam matching the opening shortage over a closer unneeded seam", () => {
        const runSeamChoice = ({ steel, concrete }) => {
            const scene = createHeadlessScene();
            try {
                // Near factionB spawn (45, 28), place concrete closer than steel.
                const mapData = buildFlatMap({
                    stripMines: [
                        createStripMineSite({
                            id: "b-conc",
                            x: 38,
                            y: 32,
                            resourceType: "concrete",
                            size: 12,
                            rampDirection: "north",
                            pocketCount: 1,
                            amount: 400
                        }),
                        createStripMineSite({
                            id: "b-steel",
                            x: 24,
                            y: 4,
                            resourceType: "steel",
                            size: 12,
                            rampDirection: "south",
                            pocketCount: 1,
                            amount: 400
                        })
                    ]
                });
                enterHeadless(scene, {
                    mapData,
                    seed: 3,
                    players: [
                        { faction: "factionA", isHuman: true, aiDifficulty: null },
                        { faction: "factionB", isHuman: false, aiDifficulty: "normal" }
                    ],
                    playerFaction: "factionA",
                    openingIds: { factionB: "fast-raider" }
                });
                setFactionResource(scene.match, "factionB", "steel", steel);
                setFactionResource(scene.match, "factionB", "concrete", concrete);
                setFactionResource(scene.match, "factionB", "dirty-energy", 20);
                setFactionResource(scene.match, "factionB", "food", 20);

                // Run enough steps for the AI mine to pick its target seam pocket and unpack.
                runSeconds(scene, 45);
                const mine = [...scene.world.entities].find((e) => {
                    const u = e.getComponent(UnitComponent);
                    return e.active && u?.faction === "factionB" && u.unitType === "mobile-mine";
                });
                return mine?.getComponent(MobileMineComponent)?.resourceType || null;
            } finally {
                scene.exit();
            }
        };

        // Lacking steel (power needs 4c, 4s) -> must drive past closer concrete to steel.
        expect(runSeamChoice({ steel: 0, concrete: 30 })).toBe("steel");
        // Lacking concrete -> must pick concrete.
        expect(runSeamChoice({ steel: 30, concrete: 0 })).toBe("concrete");
    });

    test("replaces a spent mobile mine and unpacks the replacement onto the next free seam", () => {
        const scene = createHeadlessScene();
        try {
            const mapData = buildFlatMap({
                stripMines: [
                    createStripMineSite({
                        id: "b-steel",
                        x: 38,
                        y: 4,
                        resourceType: "steel",
                        size: 12,
                        rampDirection: "south",
                        pocketCount: 1,
                        amount: 500
                    }),
                    createStripMineSite({
                        id: "b-conc",
                        x: 38,
                        y: 36,
                        resourceType: "concrete",
                        size: 12,
                        rampDirection: "north",
                        pocketCount: 1,
                        amount: 500
                    })
                ]
            });
            enterHeadless(scene, {
                mapData,
                seed: 11,
                players: [
                    { faction: "factionA", isHuman: true, aiDifficulty: null },
                    { faction: "factionB", isHuman: false, aiDifficulty: "normal" }
                ],
                playerFaction: "factionA",
                openingIds: { factionB: "fast-raider" }
            });
            for (const res of ["food", "concrete", "steel", "dirty-energy", "diesel"]) {
                addFactionResource(scene.match, "factionB", res, 80);
            }

            // Advance until factory stands and initial mine is unpacked.
            for (let i = 0; i < 120 * 15; i++) {
                scene.update(STEP);
                const hasFactory = [...scene.world.entities].some((e) => {
                    const b = e.getComponent(BuildingComponent);
                    return e.active && b?.faction === "factionB" && b.buildingType === "factory" && !b.constructing;
                });
                const mine = [...scene.world.entities].find((e) => {
                    const u = e.getComponent(UnitComponent);
                    return e.active && u?.faction === "factionB" && u.unitType === "mobile-mine";
                });
                if (hasFactory && mine?.getComponent(MobileMineComponent)?.unpacked) break;
            }

            const firstMine = [...scene.world.entities].find((e) => {
                const u = e.getComponent(UnitComponent);
                return e.active && u?.faction === "factionB" && u.unitType === "mobile-mine";
            });
            expect(firstMine?.getComponent(MobileMineComponent)?.unpacked).toBe(true);
            const firstMineId = firstMine.id;
            const firstSeamType = firstMine.getComponent(MobileMineComponent).resourceType;

            // Deplete the first mobile mine so it sits spent on the map.
            const firstMineComp = firstMine.getComponent(MobileMineComponent);
            firstMineComp.storedAmount = 0;
            firstMineComp.state = "seam_depleted";

            runSeconds(scene, 75);

            const replacementMine = [...scene.world.entities].find((e) => {
                const u = e.getComponent(UnitComponent);
                return e.active && e.id !== firstMineId && u?.faction === "factionB" && u.unitType === "mobile-mine";
            });
            expect(replacementMine).toBeDefined();
            const repComp = replacementMine.getComponent(MobileMineComponent);
            expect(repComp.unpacked).toBe(true);
            expect(repComp.resourceType).toBe("concrete");
            expect(repComp.resourceType).not.toBe(firstSeamType);
        } finally {
            scene.exit();
        }
    });

    test("skips an unpayable opening step after 60s with no income and builds the following payable steps", () => {
        const customBuildOrders = {
            factionB: {
                openings: [{
                    id: "blocked-opening",
                    name: "Blocked Opening",
                    targetTier2TimeMs: 90000,
                    steps: [
                        { itemId: "power", category: "building", producer: "hq", targetCount: 1 },
                        { itemId: "unpayable-test", category: "building", producer: "hq", targetCount: 1 },
                        { itemId: "barracks", category: "building", producer: "hq", targetCount: 1 },
                        { itemId: "rifle", category: "unit", producer: "barracks", targetCount: 1 }
                    ]
                }]
            }
        };
        const buildings = new Map(gameData.buildings);
        buildings.set("unpayable-test", {
            id: "unpayable-test",
            name: "Unpayable Test",
            faction: "all",
            role: "tech",
            footprint: { width: 2, height: 2 },
            maxHealth: 200,
            buildTime: 5,
            costs: { crystal: 25 },
            prerequisites: []
        });
        const customData = Object.assign(
            Object.create(Object.getPrototypeOf(gameData)),
            gameData,
            {
                buildings,
                buildOrders: customBuildOrders,
                getBuildingInfo: (id) => buildings.get(id) || null,
                getAvailableBuildings: () => [...buildings.values()]
            }
        );

        const scene = createHeadlessScene(customData);
        try {
            const mapData = buildFlatMap();
            enterHeadless(scene, {
                mapData,
                seed: 13,
                players: [
                    { faction: "factionA", isHuman: true, aiDifficulty: null },
                    { faction: "factionB", isHuman: false, aiDifficulty: "normal" }
                ],
                playerFaction: "factionA",
                openingIds: { factionB: "blocked-opening" }
            });

            // Remove crystal stock so unpayable-test can never be afforded with zero income.
            setFactionResource(scene.match, "factionB", "crystal", 0);
            expect(getFactionResources(scene.match, "factionB").crystal || 0).toBe(0);

            const ctrl = scene.skirmishAI.controllers[0];
            runSeconds(scene, 45);
            expect(ctrl.executor.skippedIndices.has(1)).toBe(false);

            runSeconds(scene, 45); // Total 90s (> 60s wait after power finishes building and placing)
            expect(ctrl.executor.skippedIndices.has(1)).toBe(true);

            // Give enough time for barracks and rifle to finish training.
            runSeconds(scene, 50);
            const hasBarracks = [...scene.world.entities].some((e) => {
                const b = e.getComponent(BuildingComponent);
                return e.active && b?.faction === "factionB" && b.buildingType === "barracks" && !b.constructing;
            });
            const hasRifle = [...scene.world.entities].some((e) => {
                const u = e.getComponent(UnitComponent);
                return e.active && u?.faction === "factionB" && u.unitType === "rifle";
            });
            expect(hasBarracks).toBe(true);
            expect(hasRifle).toBe(true);
        } finally {
            scene.exit();
        }
    });

    test.each(SEEDS)(
        "seed %i: real headless GameScene reaches factory, 8 fighting units, and an attack within 10 minutes",
        async (seed) => {
            const mapData = await createCompetitiveGenerator(2, { seed }).generateMap({ seed });
            const scene = createHeadlessScene();
            try {
                enterHeadless(scene, {
                    mapData,
                    seed,
                    players: [
                        { faction: "factionA", isHuman: false, aiDifficulty: "normal" },
                        { faction: "factionB", isHuman: false, aiDifficulty: "normal" }
                    ],
                    playerFaction: null
                });

                const peakCombat = { factionA: 0, factionB: 0 };
                const builtCombatIds = { factionA: new Set(), factionB: new Set() };
                const sawFactory = { factionA: false, factionB: false };

                for (let step = 0; step < TEN_MINUTES_STEPS; step++) {
                    scene.update(STEP);
                    if (step % 15 === 0) {
                        const liveCombat = { factionA: 0, factionB: 0 };
                        for (const entity of scene.world.entities) {
                            if (!entity.active || entity.destroyed) continue;
                            const hp = entity.getComponent(HealthComponent);
                            if (hp?.isDead) continue;
                            const b = entity.getComponent(BuildingComponent);
                            if (b && !b.constructing && b.buildingType === "factory") {
                                sawFactory[b.faction] = true;
                            }
                            const u = entity.getComponent(UnitComponent);
                            if (u && (u.faction === "factionA" || u.faction === "factionB")) {
                                const def = gameData.getUnitInfo(u.unitType);
                                if (def?.weapon) {
                                    liveCombat[u.faction] += 1;
                                    builtCombatIds[u.faction].add(entity.id);
                                }
                            }
                        }
                        peakCombat.factionA = Math.max(peakCombat.factionA, liveCombat.factionA);
                        peakCombat.factionB = Math.max(peakCombat.factionB, liveCombat.factionB);

                        const allReady = scene.skirmishAI.controllers.every((ctrl) => (
                            sawFactory[ctrl.faction]
                            && builtCombatIds[ctrl.faction].size >= 8
                            && ctrl.attacksLaunched >= 1
                        ));
                        if (allReady) break;
                    }
                }

                for (const ctrl of scene.skirmishAI.controllers) {
                    const f = ctrl.faction;
                    expect({ seed, faction: f, sawFactory: sawFactory[f] }).toEqual({
                        seed,
                        faction: f,
                        sawFactory: true
                    });
                    expect({ seed, faction: f, combatUnitsBuilt: builtCombatIds[f].size }).toEqual({
                        seed,
                        faction: f,
                        combatUnitsBuilt: expect.any(Number)
                    });
                    expect(builtCombatIds[f].size).toBeGreaterThanOrEqual(8);
                    expect(ctrl.attacksLaunched).toBeGreaterThanOrEqual(1);
                }
            } finally {
                scene.exit();
            }
        },
        120000
    );
});
