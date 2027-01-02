/**
 * @jest-environment node
 */
import { World } from "../../ecs/World.js";
import { BuildingComponent, HealthComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { CommandQueue, CommandSystem, COMMAND_TYPES } from "../../core/CommandSystem.js";
import { deserializeMatch, serializeMatch } from "../../core/SaveLoad.js";
import { createMatchState } from "../matchState.js";
import { placeNeutralTowns, stepNeutralTowns } from "../neutralTowns.js";
import { layoutMatchTowns } from "../../mapgen/townLayout.js";
import { collectSideAssets } from "../winConditions.js";
import {
    CIVILIAN_MODES,
    CIVILIAN_SIDE_ID,
    MAYOR_TEMPERS,
    applyCivilianOrder,
    createCivilianSide,
    evaluateTownDecision,
    stepCivilianSide
} from "../civilianSide.js";

function makeTownMatch(seed = 42, mode = CIVILIAN_MODES.REBUILD_AND_GROW, moreStarts = []) {
    const match = createMatchState({ factions: ["factionA", "factionB"] });
    match.civilianMode = mode;
    const towns = placeNeutralTowns({
        width: 256,
        height: 256,
        startPositions: [
            { x: 64, y: 128 },
            { x: 192, y: 128 },
            { x: 128, y: 64 },
            { x: 128, y: 192 },
            ...moreStarts
        ],
        seed,
        climate: "temperate"
    });
    const layouts = layoutMatchTowns({ towns, climate: "temperate", seed, width: 256, height: 256 });
    towns.forEach((t, i) => { t.layout = layouts[i]; });
    match.neutralTowns = towns;
    match.civilianSide = createCivilianSide({ mode, towns, seed });
    return match;
}

describe("TW18 civilian side", () => {
    test("follows exact need priority order and respects setup modes", () => {
        const town = { id: "t1", food: 60, lit: true, layout: { buildings: [{ health: 200, maxHealth: 200 }] } };
        const mayor = { temper: "busy", purse: 200, lastBuildSec: -1000 };

        expect(evaluateTownDecision(town, mayor, { simSec: 10, danger: true }).action).toBe("shelter");
        expect(evaluateTownDecision({ ...town, food: 5 }, mayor, { simSec: 10 }).action).toBe("ration-and-ask");
        expect(evaluateTownDecision({ ...town, lit: false }, mayor, { simSec: 10 }).action).toBe("ration-and-ask");
        const damaged = { ...town, layout: { buildings: [{ health: 100, maxHealth: 200 }] } };
        expect(evaluateTownDecision(damaged, mayor, { simSec: 10 }).action).toBe("rebuild");
        expect(evaluateTownDecision(town, mayor, { simSec: 10, mode: CIVILIAN_MODES.REBUILD_AND_GROW }).action).toBe("grow");
        expect(evaluateTownDecision(town, mayor, { simSec: 10, mode: CIVILIAN_MODES.REBUILD_ONLY }).action).toBe("work-and-trade");
        expect(evaluateTownDecision(damaged, mayor, { simSec: 10, mode: CIVILIAN_MODES.STATIC }).action).toBe("hold-steady");
    });

    test("assigns deterministic tempers from seed and ignores civilians in win/loss assets", () => {
        const a = makeTownMatch(77);
        const b = makeTownMatch(77);
        expect(a.civilianSide).toEqual(b.civilianSide);
        for (const m of Object.values(a.civilianSide.mayors)) {
            expect(MAYOR_TEMPERS).toContain(m.temper);
        }

        const world = new World();
        const civHouse = world.createEntity();
        civHouse.addComponent(new BuildingComponent("house", CIVILIAN_SIDE_ID, 48, 48));
        civHouse.addComponent(new HealthComponent(200));
        civHouse.addComponent(new TransformComponent(50, 50));

        const civUnit = world.createEntity();
        civUnit.addComponent(new UnitComponent("civilian", CIVILIAN_SIDE_ID));
        civUnit.addComponent(new TransformComponent(60, 60));

        const assets = collectSideAssets(world);
        expect(assets.has(CIVILIAN_SIDE_ID)).toBe(false);
        expect(a.civilianSide.hasHQ).toBe(false);
        expect(a.civilianSide.hasArmy).toBe(false);
        expect(a.civilianSide.countsForWinLoss).toBe(false);
    });

    test("executes orders as serializable CommandSystem commands, staying in lockstep and surviving save/load", () => {
        const runClient = (seed) => {
            const world = new World();
            const match = makeTownMatch(seed);
            const cs = new CommandSystem();
            for (let t = 0; t <= 120; t += 5) {
                stepCivilianSide(match, { simSec: t, tick: t * 15, commandSystem: cs });
                cs.processTick(t * 15, { world, match });
            }
            return { world, match, cs };
        };

        const c1 = runClient(101);
        const c2 = runClient(101);
        expect(c1.match.civilianSide).toEqual(c2.match.civilianSide);

        const qJson = JSON.stringify({ type: COMMAND_TYPES.CIVILIAN_ORDER, playerId: CIVILIAN_SIDE_ID, payload: { townId: "town-1", action: "work-and-trade", reason: "test", simSec: 10 } });
        const parsed = JSON.parse(qJson);
        expect(parsed.type).toBe("civilian_order");
        expect(applyCivilianOrder(c1.match, parsed.payload).ok).toBe(true);

        const saved = serializeMatch({ world: c1.world, match: c1.match, seed: 101 });
        const loaded = deserializeMatch(saved, { world: new World() });
        expect(loaded.match.civilianSide).toEqual(c1.match.civilianSide);
        expect(CommandQueue).toBeDefined();
    });

    test("1-hour headless match with 7 towns and a city runs well under 0.2ms/step and fills town diaries", () => {
        const match = makeTownMatch(303, undefined, [{ x: 64, y: 64 }, { x: 192, y: 192 }]); // six players, nine towns
        const towns = match.neutralTowns.slice(0, 8); // 7 towns + 1 city
        towns[7].isCity = true;
        match.neutralTowns = towns;
        match.civilianSide = createCivilianSide({ mode: CIVILIAN_MODES.REBUILD_AND_GROW, towns, seed: 303 });

        const totalSec = 3600;
        const steps = totalSec; // 1s step granularity for 1-hour diary + timing
        const t0 = performance.now();
        for (let s = 0; s < steps; s++) {
            stepNeutralTowns(match, 1);
            stepCivilianSide(match, { simSec: s, tick: s * 15 });
        }
        const elapsedMs = performance.now() - t0;
        const avgPerStep = elapsedMs / steps;
        expect(avgPerStep).toBeLessThan(0.2);

        const diary = match.civilianSide.mayors[towns[0].id].diary;
        expect(diary.length).toBeGreaterThan(50);
    });
});
