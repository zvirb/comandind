/**
 * @jest-environment node
 */
import { World } from "../../ecs/World.js";
import { BuildingComponent, TransformComponent } from "../../ecs/Component.js";
import { BuildingFireComponent, igniteEntity } from "../../ecs/combat/BuildingFireSystem.js";
import { TileMap, TERRAIN, DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { serializeMatch, deserializeMatch } from "../../core/SaveLoad.js";
import {
    ENGINE_REPLACE_SEC,
    HOLD_BACK_TILES,
    QUIET_RESUME_SEC,
    initMatchFireBrigades,
    reportEngineAttacked,
    restoreFireBrigades,
    selectWorstFire,
    serializeFireBrigades,
    shouldYieldToFireEngine,
    stepFireBrigades
} from "../fireBrigade.js";

function makeMatch() {
    return {
        neutralTowns: [
            { id: "town-1", name: "Millbridge", size: "big-town", x: 10, y: 10, food: 60, trust: { factionA: 30, factionB: 5 } },
            { id: "town-2", name: "Oakhaven", size: "village", x: 40, y: 10, food: 60, trust: { factionA: 20, factionB: 20 } },
            { id: "town-3", name: "Metropolis", size: "major-city", x: 10, y: 40, food: 60, trust: { factionA: 15, factionB: 0 } }
        ]
    };
}

describe("TW04: Town fire brigade", () => {
    test("creates correct stations, engines/hand-pumps and neutrality flags per town size", () => {
        const match = makeMatch();
        initMatchFireBrigades(match);

        expect(match.fireBrigades["town-1"].stations).toHaveLength(1);
        expect(match.fireBrigades["town-1"].engines).toHaveLength(2);
        expect(match.fireBrigades["town-1"].engines[0].apparatus).toBe("fire-engine");

        expect(match.fireBrigades["town-2"].stations).toHaveLength(1);
        expect(match.fireBrigades["town-2"].engines).toHaveLength(1);
        expect(match.fireBrigades["town-2"].engines[0].apparatus).toBe("hand-pump");

        expect(match.fireBrigades["town-3"].stations).toHaveLength(2);
        expect(match.fireBrigades["town-3"].engines).toHaveLength(4);

        for (const eng of match.fireBrigades["town-1"].engines) {
            expect(eng.neutral).toBe(true);
            expect(eng.autoTargetIgnore).toBe(true);
            expect(eng.commandable).toBe(false);
        }
    });

    test("selects the worst fire threatening homes first and only helps the most-trusted base", () => {
        const match = makeMatch();
        const town = match.neutralTowns[0];
        const fires = [
            { id: "grass", x: 12, y: 10, kind: "grass", intensity: 0.9, threatensHomes: false },
            { id: "home", x: 15, y: 10, kind: "town-building", intensity: 0.6, threatensHomes: true },
            { id: "untrusted-base", x: 11, y: 10, kind: "base", side: "factionB", intensity: 1.0, threatensHomes: false },
            { id: "trusted-base", x: 11, y: 11, kind: "base", side: "factionA", intensity: 0.8, threatensHomes: false }
        ];
        expect(selectWorstFire(town, fires, match).id).toBe("home");
        expect(selectWorstFire(town, fires.filter((f) => f.id !== "home"), match).id).toBe("trusted-base");
        expect(selectWorstFire(town, [fires[2]], match)).toBeNull();
    });

    test("drives out with bell ringing, vehicles yield, and puts out an ECS BuildingFireComponent fire", () => {
        const match = makeMatch();
        initMatchFireBrigades(match);
        const world = new World(1);
        const b = world.createEntity();
        b.addComponent(new TransformComponent(18 * DEFAULT_TILE_SIZE, 10 * DEFAULT_TILE_SIZE));
        b.addComponent(new BuildingComponent("house", "civilians", 400));
        b.addComponent(new BuildingFireComponent({ flammability: "high", objectKind: "home" }));
        igniteEntity(b, { cause: "flame", nowMs: 0 });
        world.refreshEntity(b);

        // First step: engine drives out ringing bell
        stepFireBrigades(match, 0.5, { world, simSec: 1 });
        const eng = match.fireBrigades["town-1"].engines[0];
        expect(eng.state).toBe("driving");
        expect(eng.bellRinging).toBe(true);
        expect(shouldYieldToFireEngine({ x: eng.x + 1, y: eng.y }, match)).toBe(true);

        // Step until fire is extinguished
        for (let t = 2; t <= 12; t++) {
            stepFireBrigades(match, 1.0, { world, simSec: t });
        }
        expect(b.getComponent(BuildingFireComponent).onFire).toBe(false);
    });

    test("refills at nearest hydrant or river when water runs empty", () => {
        const match = makeMatch();
        initMatchFireBrigades(match);
        const eng = match.fireBrigades["town-1"].engines[0];
        eng.water = 0;
        eng.x = 15;
        eng.y = 10;

        const map = new TileMap({ width: 32, height: 32, defaultTerrain: TERRAIN.GROUND });
        map.setTerrain(17, 10, TERRAIN.WATER); // river 2 tiles away

        stepFireBrigades(match, 0.5, { tileMap: map, simSec: 1 });
        expect(eng.state).toBe("refilling");
        expect(eng.refillTarget.kind).toBe("river");

        for (let t = 2; t <= 10; t++) {
            stepFireBrigades(match, 1.0, { tileMap: map, simSec: t });
        }
        expect(eng.water).toBe(eng.maxWater);
    });

    test("waits 3 streets away during fighting within 10 tiles, avoids gas, and advances after 15s quiet", () => {
        const match = makeMatch();
        initMatchFireBrigades(match);
        const fire = { id: "house-1", x: 20, y: 10, kind: "town-building", intensity: 1.0, threatensHomes: true };
        const shots = [{ x: 22, y: 10, timeSec: 5 }];
        const gasZones = [{ x: 16, y: 10, radius: 1.5 }];

        stepFireBrigades(match, 1.0, { fires: [fire], shots, gasZones, simSec: 8 });
        const eng = match.fireBrigades["town-1"].engines[0];
        expect(eng.state).toBe("waiting-fight");
        expect(Math.hypot(eng.x - fire.x, eng.y - fire.y)).toBeGreaterThanOrEqual(HOLD_BACK_TILES - 0.5);

        // Once quiet for 15 seconds (time 5 + 15 = 20 -> at 21s it advances!)
        for (let s = 21; s <= 35; s++) {
            stepFireBrigades(match, 1.0, { fires: [fire], shots, gasZones, simSec: s });
        }
        expect(fire.extinguished).toBe(true);
    });

    test("retreats when shot at, lowers trust in every town when destroyed, and replaces after 5m only when fed", () => {
        const match = makeMatch();
        initMatchFireBrigades(match);
        const eng = match.fireBrigades["town-1"].engines[0];
        const beforeT1 = match.neutralTowns[0].trust.factionA;
        const beforeT2 = match.neutralTowns[1].trust.factionA;
        const beforeT3 = match.neutralTowns[2].trust.factionA;

        const hit = reportEngineAttacked(match, eng.id, "factionA", 40, 10);
        expect(hit.hit).toBe(true);
        expect(hit.destroyed).toBe(false);
        expect(eng.state).toBe("retreating");

        const kill = reportEngineAttacked(match, eng.id, "factionA", 999, 20);
        expect(kill.destroyed).toBe(true);
        expect(eng.state).toBe("destroyed");
        expect(match.neutralTowns[0].trust.factionA).toBeLessThan(beforeT1);
        expect(match.neutralTowns[1].trust.factionA).toBeLessThan(beforeT2);
        expect(match.neutralTowns[2].trust.factionA).toBeLessThan(beforeT3);

        // Starving town does NOT replace after 5 minutes
        match.neutralTowns[0].food = 0;
        stepFireBrigades(match, 1.0, { simSec: 20 + ENGINE_REPLACE_SEC + 5 });
        expect(eng.state).toBe("destroyed");

        // Fed town DOES replace after 5 minutes
        match.neutralTowns[0].food = 40;
        stepFireBrigades(match, 1.0, { simSec: 20 + ENGINE_REPLACE_SEC + 6 });
        expect(eng.state).toBe("station");
        expect(eng.health).toBe(eng.maxHealth);
    });

    test("survives save/load round-trip and replays deterministically", () => {
        const run = () => {
            const match = makeMatch();
            initMatchFireBrigades(match);
            const fire = { id: "f1", x: 17, y: 10, kind: "town-building", intensity: 0.9, threatensHomes: true };
            for (let s = 1; s <= 10; s++) {
                stepFireBrigades(match, 0.5, { fires: [fire], simSec: s * 0.5 });
            }
            const snap = serializeFireBrigades(match);
            const copy = makeMatch();
            restoreFireBrigades(copy, snap);
            expect(copy.fireBrigades).toEqual(match.fireBrigades);

            const world = new World(7);
            const saved = serializeMatch({ world, match, seed: 7 });
            const loaded = deserializeMatch(saved, { world: new World(7) });
            expect(loaded.match.fireBrigades).toEqual(match.fireBrigades);
            return { fire, brigades: match.fireBrigades };
        };
        const r1 = run();
        const r2 = run();
        expect(r1).toEqual(r2);
    });
});
