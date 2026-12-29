/**
 * Gate tests for B10: Research the next tier with resources.
 * - No tier opens without research even when prerequisite buildings stand.
 * - Prerequisite buildings remain required to start research.
 * - Research spends materials bit by bit, pauses when short naming the missing material, and resumes automatically.
 * - Destroying, selling, or cancelling the researching HQ stops research immediately and keeps paid instalments spent.
 * - Saves preserve active research progress, paid steps, pause state, and researched tiers; replays match bit-for-bit.
 * - Headquarters card displays tier badge, next-tier button/cost/prerequisites, % progress, shortage wait, and cancel.
 * - A computer player researches and reaches Tier 2 under the shipped rules.json numbers.
 */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { ReplayPlayer, ReplayRecorder } from "../../../core/ReplaySystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { resolveWeapons } from "../../../data/dataValidation.js";
import { normalizeDefinitions } from "../../../data/gameData.js";
import { addFactionResource, createMatchState, getFactionResources } from "../../../game/matchState.js";
import { TileMap } from "../../../map/TileMap.js";
import { BaseControls } from "../../../ui/BaseControls.js";
import { BuildingComponent, HealthComponent } from "../../Component.js";
import { Entity } from "../../Entity.js";
import { EntityFactory } from "../../EntityFactory.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { BaseStockSystem } from "../../economy/BaseStockSystem.js";
import { PowerSystem } from "../../economy/PowerSystem.js";
import { World } from "../../World.js";
import { BaseBuildingSystem } from "../BaseBuildingSystem.js";
import { BuildingProgressSystem } from "../BuildingProgressSystem.js";
import { runHeadlessMatch } from "../../../ai/headless/HeadlessMatchRunner.js";

const read = (name) => JSON.parse(fs.readFileSync(`public/assets/data/${name}.json`, "utf8"));
const T = 48;
const rules = read("rules");
const weapons = new Map(Object.entries(read("weapons")).filter(([k]) => !k.startsWith("_")));
const buildingDefs = resolveWeapons(normalizeDefinitions(read("buildings")), weapons);
const unitDefs = resolveWeapons(normalizeDefinitions(read("units")), weapons);
const gameData = {
    rules,
    buildings: buildingDefs,
    units: unitDefs,
    weapons,
    getBuildingInfo: (id) => buildingDefs.get(id),
    getUnitInfo: (id) => unitDefs.get(id),
    getWeaponInfo: (id) => weapons.get(id),
    getPlaceholderTexture: () => PIXI.Texture.EMPTY,
    getTileSize: () => T,
    getFactionColor: () => 0xffffff
};

const RICH_T1 = {
    food: 200,
    concrete: 300,
    steel: 400,
    diesel: 100,
    copper: 100,
    crystal: 100,
    "dirty-energy": 100,
    "clean-energy": 50
};

function setUp({
    startingResources = RICH_T1,
    researchedTiers = [1],
    withControls = false,
    tickHz = 15,
    onCommandExecuted = null
} = {}) {
    const match = createMatchState({ startingResources, researchedTiers });
    const world = new World();
    const tileMap = new TileMap({ width: 90, height: 40, tileSize: T });
    const entityFactory = new EntityFactory(world, gameData);
    const power = new PowerSystem(world, { buildingDefs, tileSize: T, match, rules });
    const progress = new BuildingProgressSystem(world, { match, tileSize: T, buildingDefs });
    const stocks = new BaseStockSystem(world, { match, tileSize: T, buildingDefs });
    const refused = [];
    const ready = [];
    const base = new BaseBuildingSystem(world, {
        match,
        tileMap,
        entityFactory,
        buildingDefs,
        unitDefs,
        rules,
        power,
        progress,
        onRefused: (side, msg) => refused.push({ side, msg }),
        onReady: (side, itemId, category) => ready.push({ side, itemId, category })
    });
    for (const system of [new PathfindingSystem(world, tileMap), stocks, progress, power, base]) {
        world.addSystem(system);
    }
    const commands = new CommandSystem({ defaultPlayerId: "factionA" });
    const selection = {
        selectedEntities: new Set(),
        toolActive: false,
        clearSelection() { this.selectedEntities.clear(); },
        selectEntity(entity) { this.selectedEntities.add(entity); }
    };
    const controls = withControls
        ? new BaseControls({
            application: { addToLayer: jest.fn(), view: null },
            camera: { screenWidth: 1280, screenHeight: 720, screenToWorld: (x, y) => ({ x, y }), centerOn: jest.fn() },
            world,
            tileMap,
            base,
            power,
            progress,
            transport: { lines: new Map(), flows: new Map() },
            commandSystem: commands,
            selectionSystem: selection,
            faction: "factionA",
            onNotice: jest.fn(),
            isRadarShown: () => true
        })
        : null;

    const dt = 1 / tickHz;
    const run = (seconds) => {
        const steps = Math.max(1, Math.round(seconds * tickHz));
        for (let i = 0; i < steps; i++) {
            commands.processTick(world.tick + 1, {
                world,
                match,
                buildingDefs,
                sellBuilding: (entity) => progress.sell(entity),
                onEvent: (event) => {
                    onCommandExecuted?.(event);
                    base.handleCommand(event);
                }
            });
            world.stepFixedTick(dt);
            controls?.update();
        }
    };
    const put = (type, tx, ty, faction = "factionA") => {
        const { width, height } = buildingDefs.get(type);
        const entity = base.putUp(type, faction, { tx, ty, width, height });
        entity.getComponent(BuildingComponent).unitToBring = null;
        return entity;
    };
    const order = (type, payload = {}, playerId = "factionA") => {
        commands.enqueue(type, payload, { tick: world.tick + 1, playerId });
        run(dt);
    };
    const destroy = () => {
        controls?.destroy();
        world.destroy();
    };
    return { world, match, tileMap, base, power, progress, commands, selection, controls, refused, ready, run, put, order, destroy };
}

describe("B10: tier research rules", () => {
    test("no tier opens without research even when all prerequisite buildings stand", () => {
        const game = setUp();
        try {
            game.put("hq", 2, 10);
            game.put("power", 8, 8);
            game.put("power-adv", 12, 8);
            game.put("refinery", 8, 12);
            game.put("factory", 16, 12);
            game.put("radar", 24, 8);
            game.put("tech", 24, 12);
            game.put("repair", 24, 16);
            game.run(0.5);

            expect(game.base.currentTierOf("factionA")).toBe(1);

            game.order(COMMAND_TYPES.BUILD, { itemId: "radar-station", category: "building" });
            game.order(COMMAND_TYPES.BUILD, { itemId: "light-tank", category: "unit" });
            game.order(COMMAND_TYPES.BUILD, { itemId: "transport-speed", category: "upgrade" });

            expect(game.refused.map(({ msg }) => msg)).toEqual([
                "Research Tier 2 first.",
                "Research Tier 2 first.",
                "Research Tier 2 first."
            ]);
            expect(game.base.yardOf("factionA").queue.length).toBe(0);
            expect(game.base.unitQueueOf("factionA", "build-vehicles").length).toBe(0);
        } finally {
            game.destroy();
        }
    });

    test("prerequisite buildings remain required before tier research can start", () => {
        const game = setUp();
        try {
            const hq = game.put("hq", 2, 10);
            game.put("power", 8, 10);
            game.run(0.3);

            game.order(COMMAND_TYPES.RESEARCH_TIER, { tier: 2, buildingId: hq.id });
            expect(game.base.researchOf("factionA")).toBeNull();
            expect(game.refused).toHaveLength(1);
            expect(game.refused[0].msg).toMatch(/^Build first: /);
        } finally {
            game.destroy();
        }
    });

    test("research spends bit by bit, pauses naming the missing material, and resumes automatically", () => {
        const game = setUp({
            startingResources: {
                food: 200,
                concrete: 300,
                steel: 20,
                diesel: 0,
                copper: 0,
                crystal: 0,
                "dirty-energy": 60,
                "clean-energy": 0
            },
            tickHz: 5
        });
        try {
            const hq = game.put("hq", 2, 10);
            game.put("power", 8, 10);
            game.put("refinery", 12, 10);
            game.put("factory", 18, 10);
            game.run(0.4);

            const t2 = rules.techTiers["2"];
            game.order(COMMAND_TYPES.RESEARCH_TIER, { tier: 2, buildingId: hq.id });
            expect(game.base.researchOf("factionA")).not.toBeNull();

            // Run until steel runs dry (steel starts at 20 out of 140).
            game.run(Math.ceil(t2.seconds * 0.35));
            const paused = game.base.researchOf("factionA");
            expect(paused).not.toBeNull();
            expect(paused.paused).toBe(true);
            expect(paused.missingResource).toBe("steel");
            expect(paused.pausedMessage).toBe("Paused: waiting for Steel");
            expect(getFactionResources(game.match, "factionA").steel).toBe(0);
            expect(game.base.currentTierOf("factionA")).toBe(1);

            const frozenProgress = paused.progressMs;
            game.run(30);
            expect(game.base.researchOf("factionA").progressMs).toBe(frozenProgress);
            expect(game.base.researchOf("factionA").paused).toBe(true);

            // Resupply steel and verify automatic resume and completion.
            addFactionResource(game.match, "factionA", "steel", 300);
            game.run(t2.seconds);

            expect(game.base.researchOf("factionA")).toBeNull();
            expect(game.base.currentTierOf("factionA")).toBe(2);
            expect(game.ready.some((r) => r.itemId === "tier-2" && r.category === "research")).toBe(true);
            expect(game.base.optionsOf("factionA").find((o) => o.id === "radar-station").unlocked).toBe(true);
            expect(game.base.unitOptionsOf("factionA").find((o) => o.id === "light-tank").unlocked).toBe(true);
        } finally {
            game.destroy();
        }
    });

    test("destroying, selling, or cancelling the researching HQ stops research and paid instalments stay spent", () => {
        const t2 = rules.techTiers["2"];

        // 1. Destroying the HQ
        const destroyedGame = setUp({ tickHz: 5 });
        try {
            const hq = destroyedGame.put("hq", 2, 10);
            destroyedGame.put("power", 8, 10);
            destroyedGame.put("refinery", 12, 10);
            destroyedGame.put("factory", 18, 10);
            destroyedGame.run(0.4);

            destroyedGame.order(COMMAND_TYPES.RESEARCH_TIER, { tier: 2, buildingId: hq.id });
            destroyedGame.run(Math.ceil(t2.seconds * 0.25));
            const stockAfterSpend = { ...getFactionResources(destroyedGame.match, "factionA") };
            expect(stockAfterSpend.steel).toBeLessThan(RICH_T1.steel);

            hq.getComponent(HealthComponent).takeDamage(Infinity);
            destroyedGame.run(1);
            expect(destroyedGame.base.researchOf("factionA")).toBeNull();
            expect(destroyedGame.base.currentTierOf("factionA")).toBe(1);
            expect(getFactionResources(destroyedGame.match, "factionA").steel).toBe(stockAfterSpend.steel);
        } finally {
            destroyedGame.destroy();
        }

        // 2. Selling the HQ
        const soldGame = setUp({ tickHz: 5 });
        try {
            const hq = soldGame.put("hq", 2, 10);
            soldGame.put("power", 8, 10);
            soldGame.put("refinery", 12, 10);
            soldGame.put("factory", 18, 10);
            soldGame.run(0.4);

            soldGame.order(COMMAND_TYPES.RESEARCH_TIER, { tier: 2, buildingId: hq.id });
            soldGame.run(Math.ceil(t2.seconds * 0.2));
            const paidSteel = soldGame.base.researchOf("factionA").build.paid.steel;
            expect(paidSteel).toBeGreaterThan(0);

            soldGame.order(COMMAND_TYPES.SELL, { entityId: hq.id });
            soldGame.run(1);
            expect(soldGame.base.researchOf("factionA")).toBeNull();
            expect(soldGame.base.currentTierOf("factionA")).toBe(1);
            // Paid research steel stays spent (HQ sell refund returns only building share, never research instalments).
            const hqSteelRefund = Math.floor(buildingDefs.get("hq").costs.steel * 0.5);
            expect(getFactionResources(soldGame.match, "factionA").steel).toBeLessThanOrEqual(
                RICH_T1.steel - paidSteel + hqSteelRefund
            );
        } finally {
            soldGame.destroy();
        }

        // 3. Voluntary cancel stops further drain without refunding paid instalments
        const cancelGame = setUp({ tickHz: 5 });
        try {
            const hq = cancelGame.put("hq", 2, 10);
            cancelGame.put("power", 8, 10);
            cancelGame.put("refinery", 12, 10);
            cancelGame.put("factory", 18, 10);
            cancelGame.run(0.4);

            cancelGame.order(COMMAND_TYPES.RESEARCH_TIER, { tier: 2, buildingId: hq.id });
            cancelGame.run(Math.ceil(t2.seconds * 0.2));
            const stockAtCancel = { ...getFactionResources(cancelGame.match, "factionA") };
            expect(stockAtCancel.steel).toBeLessThan(RICH_T1.steel);

            cancelGame.order(COMMAND_TYPES.CANCEL_RESEARCH, { buildingId: hq.id });
            expect(cancelGame.base.researchOf("factionA")).toBeNull();
            cancelGame.run(30);
            expect(getFactionResources(cancelGame.match, "factionA").steel).toBe(stockAtCancel.steel);
            expect(cancelGame.base.currentTierOf("factionA")).toBe(1);
        } finally {
            cancelGame.destroy();
        }
    });

    test("saved match keeps active research progress, paid steps, pause state, and researched tiers", () => {
        const t2 = rules.techTiers["2"];
        const game = setUp({
            startingResources: {
                food: 200,
                concrete: 300,
                steel: 30,
                diesel: 0,
                copper: 0,
                crystal: 0,
                "dirty-energy": 60,
                "clean-energy": 0
            },
            tickHz: 5
        });
        const copy = setUp({ tickHz: 5 });
        try {
            const hq = game.put("hq", 2, 10);
            game.put("power", 8, 10);
            game.put("refinery", 12, 10);
            game.put("factory", 18, 10);
            game.run(0.4);

            game.order(COMMAND_TYPES.RESEARCH_TIER, { tier: 2, buildingId: hq.id });
            game.run(Math.ceil(t2.seconds * 0.4));
            const beforeSave = game.base.researchOf("factionA");
            expect(beforeSave.paused).toBe(true);
            expect(beforeSave.build.completedSteps).toBeGreaterThan(0);

            const json = serializeMatch({ world: game.world, match: game.match, commandSystem: game.commands });
            const restored = deserializeMatch(json, { world: copy.world, commandSystem: copy.commands });
            Object.assign(copy.match, restored.match);

            const afterLoad = copy.base.researchOf("factionA");
            expect(afterLoad.tier).toBe(beforeSave.tier);
            expect(afterLoad.progressMs).toBe(beforeSave.progressMs);
            expect(afterLoad.paused).toBe(true);
            expect(afterLoad.missingResource).toBe("steel");
            expect(afterLoad.build.completedSteps).toBe(beforeSave.build.completedSteps);
            expect(afterLoad.build.paid).toEqual(beforeSave.build.paid);

            // Finish on both saves after identical steel delivery.
            const remainSec = Math.ceil((beforeSave.buildTimeMs - beforeSave.progressMs) / 1000) + 5;
            addFactionResource(game.match, "factionA", "steel", 300);
            addFactionResource(copy.match, "factionA", "steel", 300);
            game.run(remainSec);
            copy.run(remainSec);

            expect(game.base.currentTierOf("factionA")).toBe(2);
            expect(copy.base.currentTierOf("factionA")).toBe(2);
            expect(copy.base.researchedTiersOf("factionA")).toEqual([1, 2]);
        } finally {
            game.destroy();
            copy.destroy();
        }
    });

    test("RESEARCH_TIER and CANCEL_RESEARCH replay deterministically", () => {
        const makeArena = () => {
            Entity.nextId = 1;
            const g = setUp({ tickHz: 15 });
            const hq = g.put("hq", 2, 10);
            g.put("power", 8, 10);
            g.put("refinery", 12, 10);
            g.put("factory", 18, 10);
            g.run(0.4);
            return { g, hq };
        };

        const rec = makeArena();
        const recorder = new ReplayRecorder({ seed: 42 });
        const send = (type, payload) => {
            const cmd = rec.g.commands.enqueue(type, payload, { tick: rec.g.world.tick + 1, playerId: "factionA" });
            recorder.recordCommand(cmd);
            rec.g.run(1 / 15);
        };
        try {
            send(COMMAND_TYPES.RESEARCH_TIER, { tier: 2, buildingId: rec.hq.id });
            rec.g.run(40);
            send(COMMAND_TYPES.CANCEL_RESEARCH, { buildingId: rec.hq.id });
            rec.g.run(10);
            send(COMMAND_TYPES.RESEARCH_TIER, { tier: 2, buildingId: rec.hq.id });
            rec.g.run(20);
            recorder.finish({ finalTick: rec.g.world.tick, finalHash: hashSimState(rec.g.world) });

            const rep = makeArena();
            try {
                const player = new ReplayPlayer(recorder.toJSON());
                player.currentTick = rep.g.world.tick;
                const result = player.runToEnd({
                    world: rep.g.world,
                    match: rep.g.match,
                    onEvent: (event) => rep.g.base.handleCommand(event)
                });
                expect(result.matchesExpected).toBe(true);
                expect(getFactionResources(rep.g.match, "factionA")).toEqual(getFactionResources(rec.g.match, "factionA"));
                expect(rep.g.base.researchOf("factionA").build.completedSteps).toBe(
                    rec.g.base.researchOf("factionA").build.completedSteps
                );
            } finally {
                rep.g.destroy();
            }
        } finally {
            rec.g.destroy();
        }
    });

    test("Headquarters card shows tier badge, prerequisites, active progress %, pause reason, and cancel", () => {
        const game = setUp({
            startingResources: {
                food: 200,
                concrete: 300,
                steel: 15,
                diesel: 100,
                copper: 100,
                crystal: 100,
                "dirty-energy": 60,
                "clean-energy": 50
            },
            withControls: true,
            tickHz: 5
        });
        try {
            const hq = game.put("hq", 2, 10);
            game.put("power", 8, 10);
            game.run(0.4);
            game.controls.select(hq);

            const box = document.querySelector("#tier-research-box");
            expect(box.hidden).toBe(false);
            expect(document.querySelector("#current-tier-badge").textContent).toBe("Tier 1 of 4");
            const startBtn = document.querySelector("[data-research-tier='2']");
            expect(startBtn).not.toBeNull();
            expect(startBtn.disabled).toBe(true);
            expect(box.textContent).toContain("Needs uncc cherenkovite works and uncc tank works");

            // Locked Tier 2 building cameo names tier 2 research once prereqs stand.
            game.put("refinery", 12, 10);
            game.put("factory", 18, 10);
            game.run(0.6);
            const readyBtn = document.querySelector("[data-research-tier='2']");
            expect(readyBtn).not.toBeNull();
            expect(readyBtn.disabled).toBe(false);
            expect(document.querySelector("[data-building='radar-station']").textContent).toMatch(/tier 2 research/i);

            // Start Tier 2 research via button.
            readyBtn.click();
            game.run(10);
            expect(document.querySelector("[data-cancel-research='2']")).not.toBeNull();
            expect(box.textContent).toMatch(/%/);

            // Run until steel runs out so card shows paused shortage notice.
            const t2 = rules.techTiers["2"];
            game.run(Math.ceil(t2.seconds * 0.3));
            expect(box.textContent).toContain("Paused: waiting for Steel");

            // Resupply and finish Tier 2.
            addFactionResource(game.match, "factionA", "steel", 400);
            game.run(t2.seconds);
            expect(document.querySelector("#current-tier-badge").textContent).toBe("Tier 2 of 4");
            expect(document.querySelector("[data-research-tier='3']")).not.toBeNull();
        } finally {
            game.destroy();
        }
    });

    test("a computer player researches and reaches Tier 2 under shipped rules.json numbers", () => {
        // On a compact 72x72 test map, early rushes end the match in ~9m before Tier 2's 13m research finishes.
        const res = runHeadlessMatch({
            seed: 101,
            mapTiles: 72,
            maxGameMinutes: 35,
            attackThreshold: 999,
            difficulties: { factionA: "normal", factionB: "normal" },
            stopWhen: ({ statsByFaction }) => [...statsByFaction.values()].some((s) => s.maxTierReached >= 2)
        });
        const reached = Math.max(res.stats.factionA.maxTierReached, res.stats.factionB.maxTierReached);
        const times = [res.stats.factionA.tier2ResearchedAtMs, res.stats.factionB.tier2ResearchedAtMs]
            .filter((t) => t !== null);
        expect(reached).toBeGreaterThanOrEqual(2);
        expect(times.length).toBeGreaterThanOrEqual(1);
    }, 120000);
});
