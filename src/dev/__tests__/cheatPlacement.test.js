/** QA45: what the cheats put on the map is what the side would get, where a player could put it. */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { replacedIdsForFaction } from "../../data/capabilities.js";
import { resolveWeapons } from "../../data/dataValidation.js";
import { FACTION_IDS, normalizeDefinitions } from "../../data/gameData.js";
import { BaseBuildingSystem } from "../../ecs/building/BaseBuildingSystem.js";
import { BuildingProgressSystem } from "../../ecs/building/BuildingProgressSystem.js";
import { BuildingComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { PowerSystem } from "../../ecs/economy/PowerSystem.js";
import { EntityFactory } from "../../ecs/EntityFactory.js";
import { PathfindingSystem } from "../../ecs/PathfindingSystem.js";
import { World } from "../../ecs/World.js";
import { createMatchState } from "../../game/matchState.js";
import { TERRAIN, TileMap } from "../../map/TileMap.js";
import { runCheat } from "../cheatCommands.js";
import { ownId } from "../cheatPlacement.js";

const read = (name) => JSON.parse(fs.readFileSync(`public/assets/data/${name}.json`, "utf8"));
const T = 48;
const rules = read("rules");
const buildingDefs = resolveWeapons(normalizeDefinitions(read("buildings")), new Map());
const unitDefs = resolveWeapons(normalizeDefinitions(read("units")), new Map());
const gameData = {
    buildings: buildingDefs, units: unitDefs,
    getBuildingInfo: (id) => buildingDefs.get(id),
    getUnitInfo: (id) => unitDefs.get(id),
    getAvailableBuildings: () => [...buildingDefs.values()],
    getAvailableUnits: () => [...unitDefs.values()],
    getPlaceholderTexture: () => PIXI.Texture.EMPTY,
    getTileSize: () => T,
    getFactionColor: () => 0xffffff
};

/** A match on flat ground with a straight coast in the east. */
function setup() {
    const world = new World();
    const tileMap = new TileMap({ width: 140, height: 90, tileSize: T });
    for (let y = 0; y < 90; y++) for (let x = 84; x < 140; x++) tileMap.setTerrain(x, y, TERRAIN.WATER);
    const match = createMatchState({ startingResources: { food: 90, concrete: 90, steel: 90 } });
    const entityFactory = new EntityFactory(world, gameData);
    const power = new PowerSystem(world, { buildingDefs, tileSize: T, match, rules });
    const progress = new BuildingProgressSystem(world, { match, tileSize: T, buildingDefs });
    const pathfinding = new PathfindingSystem(world, tileMap);
    const base = new BaseBuildingSystem(world, { match, tileMap, entityFactory, buildingDefs, unitDefs, rules, power, progress, pathfinding });
    for (const system of [pathfinding, progress, power, base]) world.addSystem(system);
    const camera = {
        x: 0, y: 0, screenWidth: 1280, screenHeight: 720, scale: 1, targetX: 60 * T, targetY: 40 * T,
        screenToWorld: () => ({ x: camera.targetX, y: camera.targetY }),
        centerOn(x, y) { [camera.targetX, camera.targetY] = [x, y]; }, setPosition: () => {}
    };
    const scene = {
        match, world, tileMap, entityFactory, base, services: { gameData, camera },
        spawnUnits: jest.fn((id, n, side) => Array.from({ length: n }, (_, i) => entityFactory.createUnit(id, (50 + i * 4) * T, 20 * T, side)))
    };
    const standing = () => [...world.entities.values()].filter((e) => e.active && e.getComponent(BuildingComponent));
    return { scene, base, world, tileMap, standing };
}

const typeOf = (entity) => entity.getComponent(BuildingComponent).buildingType;

describe.each(FACTION_IDS)("for %s", (faction) => {
    test("a general name gives the side's own building or unit, never a stand-in", () => {
        const { scene } = setup();
        for (const [kind, defs] of [["buildings", buildingDefs], ["units", unitDefs]]) {
            const replaced = replacedIdsForFaction(defs, faction, kind);
            for (const id of defs.keys()) {
                const own = ownId(id, kind, faction, scene.match, defs);
                if (own !== null) expect([id, own, replaced.has(own)]).toEqual([id, own, false]);
            }
        }
    });

    test("build and spawn put the own ones on the map and say so; raw keeps the general one", () => {
        const { scene, standing, world } = setup();
        expect(runCheat(`build hq ${faction}`, scene).ok).toBe(true);
        for (const id of ["power", "barracks", "factory"]) {
            const own = ownId(id, "buildings", faction, scene.match, buildingDefs);
            const { ok, text } = runCheat(`build ${id} ${faction}`, scene);
            expect([ok, text]).toEqual([true, expect.stringContaining(own)]);
            expect(text).toMatch(/at tile \d+,\d+/);
            expect(typeOf(standing().at(-1))).toBe(own);
        }
        const unit = ownId("main-tank", "units", faction, scene.match, unitDefs);
        expect(runCheat(`spawn main-tank 2 ${faction}`, scene)).toEqual({ ok: true, text: expect.stringContaining(unit) });
        expect([...world.entities.values()].filter((e) => e.getComponent(UnitComponent)).map((e) => e.getComponent(UnitComponent).unitType)).toEqual([unit, unit]);
        runCheat(`build barracks ${faction} raw`, scene);
        expect(typeOf(standing().at(-1))).toBe("barracks");
    });

    test.each(["airfield", "station", "yard", "pier", "harbour"])("expand %s puts up nothing that a player couldn't", (kind) => {
        const { scene, base, standing } = setup();
        runCheat(`build hq ${faction}`, scene);
        // A second look at each building just before it goes up, by the rules that count for a click
        const putUp = base.putUp.bind(base);
        const refused = [];
        jest.spyOn(base, "putUp").mockImplementation((id, side, place) => {
            const check = base.evaluate(side, id, place.tx, place.ty, null, place.facing);
            if (!check.valid) refused.push([id, check.reason]);
            return putUp(id, side, place);
        });
        const replaced = replacedIdsForFaction(buildingDefs, faction, "buildings");
        const result = runCheat(`expand ${kind} 15,0 ${faction}`, scene);
        expect(result).toEqual({ ok: true, text: expect.stringContaining(`Built ${kind}`) });
        expect(refused).toEqual([]);
        expect(standing().length).toBeGreaterThanOrEqual(3);
        for (const entity of standing()) expect([typeOf(entity), replaced.has(typeOf(entity))]).toEqual([typeOf(entity), false]);
    });
});

test("a refused place says why, and force skips the rules", () => {
    const { scene, standing } = setup();
    runCheat("build hq a", scene);
    const count = standing().length;
    expect(runCheat("build barracks a 100 0,0", scene)).toEqual({ ok: false, text: expect.stringContaining("A building is in the way.") });
    expect(runCheat("build barracks a 100 40,0", scene)).toEqual({ ok: false, text: expect.stringContaining("can't build on this ground") });
    expect(runCheat("build barracks a 100 -50,30", scene)).toEqual({ ok: false, text: expect.stringContaining("Too far from your base") });
    expect(standing()).toHaveLength(count);
    expect(runCheat("build barracks a 100 -50,30 force", scene).ok).toBe(true);
    expect(standing()).toHaveLength(count + 1);
});

test("aircraft stand on free stands of the airfield, and none stands on another", () => {
    const { scene, world } = setup();
    runCheat("build hq a", scene);
    runCheat("expand airfield 15,0 a", scene);
    expect(runCheat("spawn air 3 a", scene).text).toContain("3 on stands");
    const planes = [...world.entities.values()].filter((e) => e.getComponent(UnitComponent));
    expect(planes).toHaveLength(3);
    for (const plane of planes) expect(typeOf(world.getEntityById(plane.getComponent(UnitComponent).parkedAirfieldId))).toMatch(/air/);
    const at = planes.map((plane) => plane.getComponent(TransformComponent));
    for (const [i, a] of at.entries()) for (const b of at.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(T * 0.9);
});
