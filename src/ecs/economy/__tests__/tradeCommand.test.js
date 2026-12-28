import { Entity } from "../../Entity.js";
import { World } from "../../World.js";
import { BuildingComponent, HealthComponent, TransformComponent } from "../../Component.js";
import { COMMAND_TYPES, CommandSystem, executeCommand, validateCommand, createCommand } from "../../../core/CommandSystem.js";
import { ReplayPlayer, ReplayRecorder } from "../../../core/ReplaySystem.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { COMMODITY_IDS } from "../../../data/gameData.js";
import { createMatchState, getFactionResources } from "../../../game/matchState.js";
import { updateBases } from "../../../game/baseStocks.js";
import { getFactionTradeRatio } from "../trade.js";

function makeBuilding(world, faction, buildingType, { x = 0, y = 0, powered = true, constructing = false, isHeadquarters = false, isDropoff = false } = {}) {
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent(x, y));
    entity.addComponent(new HealthComponent(500));
    const building = new BuildingComponent(buildingType, faction, 100);
    building.powered = powered;
    building.constructing = constructing;
    building.isHeadquarters = isHeadquarters;
    building.isDropoff = isDropoff;
    entity.addComponent(building);
    world.refreshEntity(entity);
    return entity;
}

describe("EC12 resource trading and energy conversion commands", () => {
    test("supports all eight commodities at 4:1 default, 3:1 working refinery, and 2:1 trade depot", () => {
        const cases = [
            { label: "default (no refinery)", setup: () => {}, expectedRatio: 4 },
            {
                label: "unpowered refinery stays 4:1",
                setup: (w) => makeBuilding(w, "factionA", "refinery", { powered: false, isDropoff: true }),
                expectedRatio: 4
            },
            {
                label: "constructing refinery stays 4:1",
                setup: (w) => makeBuilding(w, "factionA", "refinery", { constructing: true, isDropoff: true }),
                expectedRatio: 4
            },
            {
                label: "HQ alone stays 4:1",
                setup: (w) => makeBuilding(w, "factionA", "hq", { isHeadquarters: true, isDropoff: true }),
                expectedRatio: 4
            },
            {
                label: "working powered refinery gives 3:1",
                setup: (w) => makeBuilding(w, "factionA", "refinery", { powered: true, isDropoff: true }),
                expectedRatio: 3
            },
            {
                label: "captured trade-depot gives 2:1",
                setup: (w) => makeBuilding(w, "factionA", "trade-depot", { powered: true }),
                expectedRatio: 2
            }
        ];

        for (const testCase of cases) {
            const world = new World();
            testCase.setup(world);
            expect(getFactionTradeRatio(world, "factionA")).toBe(testCase.expectedRatio);

            for (let i = 0; i < COMMODITY_IDS.length; i++) {
                const giveType = COMMODITY_IDS[i];
                const receiveType = COMMODITY_IDS[(i + 1) % COMMODITY_IDS.length];
                const match = createMatchState({ startingResources: { [giveType]: 10, [receiveType]: 0 } });
                const cmd = createCommand(
                    COMMAND_TYPES.TRADE_RESOURCES,
                    { giveType, receiveType },
                    { tick: 1, playerId: "factionA", seq: i }
                );
                const res = executeCommand(cmd, { world, match });
                expect(res.ok).toBe(true);
                expect(res.details.ratio).toBe(testCase.expectedRatio);
                expect(getFactionResources(match, "factionA")[giveType]).toBe(10 - testCase.expectedRatio);
                expect(getFactionResources(match, "factionA")[receiveType]).toBe(1);
            }
        }
    });

    test("refuses invalid and unaffordable trades without mutating resources", () => {
        const world = new World();
        const match = createMatchState({ startingResources: { food: 3, steel: 2 } });

        const shortCmd = createCommand(
            COMMAND_TYPES.TRADE_RESOURCES,
            { giveType: "food", receiveType: "steel" },
            { tick: 1, playerId: "factionA", seq: 0 }
        );
        const shortRes = executeCommand(shortCmd, { world, match });
        expect(shortRes.ok).toBe(false);
        expect(shortRes.reason).toBe("insufficient_resources");
        expect(getFactionResources(match, "factionA").food).toBe(3);
        expect(getFactionResources(match, "factionA").steel).toBe(2);

        const sameType = validateCommand({
            type: COMMAND_TYPES.TRADE_RESOURCES,
            tick: 1,
            playerId: "factionA",
            seq: 1,
            payload: { giveType: "steel", receiveType: "steel" }
        });
        expect(sameType.valid).toBe(false);

        const energyType = validateCommand({
            type: COMMAND_TYPES.TRADE_RESOURCES,
            tick: 1,
            playerId: "factionA",
            seq: 2,
            payload: { giveType: "dirty-energy", receiveType: "steel" }
        });
        expect(energyType.valid).toBe(false);
    });

    test("burns diesel of the right base in a running dirty plant, and never makes clean energy from goods", () => {
        const world = new World();
        const hq = makeBuilding(world, "factionA", "hq", { x: 0, y: 0, isHeadquarters: true, isDropoff: true });
        const ref = makeBuilding(world, "factionA", "refinery", { x: 2000, y: 0, isDropoff: true });
        const match = createMatchState();
        updateBases(match, "factionA", [
            { id: hq.id, x: 0, y: 0 },
            { id: ref.id, x: 2000, y: 0 }
        ], 960);
        const base1 = match.bases.factionA[0];
        const base2 = match.bases.factionA[1];
        base1.goods.diesel = 4;
        match.resources.factionA.diesel = 4;
        const buildingDefs = new Map([["power", { power: 100, energyType: "dirty" }]]);

        const cmds = new CommandSystem({ defaultPlayerId: "factionA" });
        cmds.enqueue(COMMAND_TYPES.CONVERT_ENERGY, { mode: "dirty", baseId: base2.id }, { tick: 1 });
        cmds.enqueue(COMMAND_TYPES.CONVERT_ENERGY, { mode: "dirty", baseId: base1.id }, { tick: 1 });
        expect(() => cmds.enqueue(COMMAND_TYPES.CONVERT_ENERGY, { mode: "clean", baseId: base1.id }, { tick: 2 })).toThrow();

        // Nothing mutates before processTick runs.
        expect(getFactionResources(match, "factionA").diesel).toBe(4);
        const noPlant = executeCommand(
            { type: COMMAND_TYPES.CONVERT_ENERGY, tick: 1, playerId: "factionA", seq: 9, payload: { mode: "dirty", baseId: base1.id } },
            { world, match, buildingDefs }
        );
        expect(noPlant).toMatchObject({ ok: false, reason: "no_dirty_plant" });
        makeBuilding(world, "factionA", "power", { x: 100, y: 0 });
        const t1 = cmds.processTick(1, { world, match, buildingDefs });
        expect(t1[0].ok).toBe(false);
        expect(t1[0].reason).toBe("insufficient_resources");
        expect(t1[1].ok).toBe(true);
        expect(getFactionResources(match, "factionA").diesel).toBe(2);
        expect(getFactionResources(match, "factionA")["dirty-energy"]).toBe(3);
        expect(match.pollution).toBe(3);
    });

    test("replays a sequence of trades and energy conversions identically", () => {
        function buildScenario() {
            Entity.nextId = 1;
            const world = new World();
            makeBuilding(world, "factionA", "refinery", { powered: true, isDropoff: true });
            Object.assign(makeBuilding(world, "factionA", "power").getComponent(BuildingComponent), { energyType: "dirty", powerOutput: 100 });
            const match = createMatchState({
                startingResources: { food: 9, concrete: 0, diesel: 4, copper: 2, crystal: 2 }
            });
            return { world, match };
        }

        const live = buildScenario();
        const recorder = new ReplayRecorder({ seed: 42, tickHz: 15 });
        const queue = new CommandSystem({ defaultPlayerId: "factionA" });
        const planned = [
            queue.enqueue(COMMAND_TYPES.TRADE_RESOURCES, { giveType: "food", receiveType: "concrete", count: 2 }, { tick: 1 }),
            queue.enqueue(COMMAND_TYPES.CONVERT_ENERGY, { mode: "dirty" }, { tick: 2 }),
            queue.enqueue(COMMAND_TYPES.CONVERT_ENERGY, { mode: "dirty" }, { tick: 3 }),
            queue.enqueue(COMMAND_TYPES.TRADE_RESOURCES, { giveType: "food", receiveType: "steel" }, { tick: 4 })
        ];
        recorder.recordCommands(planned);

        for (let tick = 1; tick <= 6; tick++) {
            queue.processTick(tick, { world: live.world, match: live.match });
            if (tick === 3) {
                // Capture trade depot mid-match so tick 4 executes at 2:1 instead of 3:1
                makeBuilding(live.world, "factionA", "trade-depot", { powered: true });
            }
            live.world.stepFixedTick(1 / 15);
            recorder.recordCheckpoint(tick, hashSimState(live.world));
        }
        recorder.finish({ finalTick: 6, finalHash: hashSimState(live.world) });

        expect(getFactionResources(live.match, "factionA").food).toBe(1); // 9 - 2*3 - 1*2
        expect(getFactionResources(live.match, "factionA").concrete).toBe(2);
        expect(getFactionResources(live.match, "factionA").steel).toBe(1);

        const replayJson = recorder.toJSON();
        const playback = buildScenario();
        const player = new ReplayPlayer(replayJson, { speed: 1 });
        for (let tick = 1; tick <= 6; tick++) {
            player.stepFrame({
                world: playback.world,
                match: playback.match,
                onTick: (t) => {
                    if (t === 3) {
                        makeBuilding(playback.world, "factionA", "trade-depot", { powered: true });
                    }
                }
            });
        }

        expect(player.desyncs).toEqual([]);
        expect(hashSimState(playback.world)).toBe(hashSimState(live.world));
        expect(getFactionResources(playback.match, "factionA")).toEqual(getFactionResources(live.match, "factionA"));
        expect(playback.match.pollution).toBe(live.match.pollution);
    });
});
