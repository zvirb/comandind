/**
 * Unit tests for U10: Deploy MCV into 5x5 Construction Yard and pack up (Q56).
 */

import { DEFAULT_TILE_SIZE, TERRAIN, TILE_FLAGS, TileMap } from "../../../map/TileMap.js";
import { CommandSystem, COMMAND_TYPES } from "../../../core/CommandSystem.js";
import {
    BuildingComponent,
    CommandComponent,
    HealthComponent,
    TransformComponent,
    UnitComponent
} from "../../Component.js";
import { World } from "../../World.js";
import {
    DEPLOY_REASONS,
    McvDeploySystem,
    canDeployMcv,
    deployMcvToYard,
    isConstructionYardEntity,
    isMcvEntity,
    packUpYardToMcv
} from "../McvDeploySystem.js";

function makeTileMap(w = 32, h = 32) {
    const map = new TileMap({ width: w, height: h, tileSize: DEFAULT_TILE_SIZE });
    map.terrain.fill(TERRAIN.GROUND);
    return map;
}

function spawnMcv(world, tileMap, { tx = 10, ty = 10, faction = "factionA", unitType = "builder", maxHp = 600, hp = maxHp } = {}) {
    const ts = tileMap.tileSize;
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent((tx + 0.5) * ts, (ty + 0.5) * ts));
    const health = new HealthComponent(maxHp);
    health.currentHealth = hp;
    entity.addComponent(health);
    entity.addComponent(new UnitComponent(unitType, faction));
    entity.addComponent(new CommandComponent());
    world.refreshEntity(entity);
    tileMap.setUnitOccupancy(entity.id, tx, ty, "tracked");
    return entity;
}

describe("MCV deploy into 5x5 Construction Yard and back (U10 / Q56)", () => {
    test("deploys into a 5x5 Construction Yard and packs back up across all three factions", () => {
        const cases = [
            ["factionA", "builder"],
            ["factionB", "mcv"],
            ["factionC", "salvage-crawler"]
        ];

        for (const [faction, unitType] of cases) {
            const world = new World();
            const tileMap = makeTileMap();
            const events = [];
            const mcv = spawnMcv(world, tileMap, { tx: 10, ty: 10, faction, unitType });

            expect(isMcvEntity(mcv)).toBe(true);
            const deployRes = deployMcvToYard({
                world,
                tileMap,
                entity: mcv,
                onEvent: (e) => events.push(e)
            });

            expect(deployRes.ok).toBe(true);
            expect(deployRes.width).toBe(5);
            expect(deployRes.height).toBe(5);
            expect(deployRes.tx).toBe(8);
            expect(deployRes.ty).toBe(8);

            const yard = deployRes.yard;
            expect(isConstructionYardEntity(yard)).toBe(true);
            expect(isMcvEntity(yard)).toBe(false);
            expect(world.entities.size).toBe(1);
            expect(world.entities.has(yard)).toBe(true);

            // All 25 footprint tiles marked occupied by the yard
            for (let dy = 0; dy < 5; dy++) {
                for (let dx = 0; dx < 5; dx++) {
                    expect(tileMap.getBuildingAt(8 + dx, 8 + dy)).toBe(yard.id);
                }
            }

            // Pack yard back up into original MCV unitType
            const packRes = packUpYardToMcv({
                world,
                tileMap,
                entity: yard,
                onEvent: (e) => events.push(e)
            });
            expect(packRes.ok).toBe(true);
            expect(world.entities.size).toBe(1);
            expect(packRes.mcv.getComponent(UnitComponent).unitType).toBe(unitType);
            expect(packRes.mcv.getComponent(UnitComponent).faction).toBe(faction);
            expect(packRes.tx).toBe(10);
            expect(packRes.ty).toBe(10);

            // All 25 footprint tiles freed; MCV occupies center tile again
            for (let dy = 0; dy < 5; dy++) {
                for (let dx = 0; dx < 5; dx++) {
                    expect(tileMap.getBuildingAt(8 + dx, 8 + dy)).toBe(0);
                }
            }
            expect(tileMap.getUnitsAt(10, 10, "ground")).toContain(packRes.mcv.id);
            expect(events.map((e) => e.type)).toEqual(["mcv:deployed", "yard:packed"]);
        }
    });

    test("rejects invalid 5x5 footprints (water, cliff, ramp, unbuildable, edge, elevation, building, ground unit) while allowing air units overhead", () => {
        // Water
        {
            const world = new World();
            const map = makeTileMap();
            const mcv = spawnMcv(world, map, { tx: 10, ty: 10 });
            map.setTerrain(12, 12, TERRAIN.WATER);
            const res = deployMcvToYard({ world, tileMap: map, entity: mcv });
            expect(res.ok).toBe(false);
            expect(res.reason).toBe(DEPLOY_REASONS.BLOCKED_TERRAIN);
            expect(res.check.cells[4][4]).toBe(false);
            expect(world.entities.has(mcv)).toBe(true);
        }

        // Cliff
        {
            const world = new World();
            const map = makeTileMap();
            const mcv = spawnMcv(world, map, { tx: 10, ty: 10 });
            map.setTerrain(9, 8, TERRAIN.CLIFF);
            expect(canDeployMcv({ entity: mcv, tileMap: map }).reason).toBe(DEPLOY_REASONS.BLOCKED_TERRAIN);
        }

        // Ramp flag & unbuildable strip-mine pit flag
        {
            const world = new World();
            const map = makeTileMap();
            const mcv = spawnMcv(world, map, { tx: 10, ty: 10 });
            map.flags[map.index(8, 10)] |= TILE_FLAGS.RAMP;
            expect(canDeployMcv({ entity: mcv, tileMap: map }).reason).toBe(DEPLOY_REASONS.BLOCKED_TERRAIN);
            map.flags[map.index(8, 10)] = TILE_FLAGS.UNBUILDABLE;
            expect(canDeployMcv({ entity: mcv, tileMap: map }).reason).toBe(DEPLOY_REASONS.BLOCKED_TERRAIN);
        }

        // Out of bounds near edge
        {
            const world = new World();
            const map = makeTileMap();
            const mcv = spawnMcv(world, map, { tx: 1, ty: 1 });
            expect(canDeployMcv({ entity: mcv, tileMap: map }).reason).toBe(DEPLOY_REASONS.OUT_OF_BOUNDS);
        }

        // Elevation mismatch
        {
            const world = new World();
            const map = makeTileMap();
            const mcv = spawnMcv(world, map, { tx: 10, ty: 10 });
            map.elevation[map.index(12, 10)] = 1;
            expect(canDeployMcv({ entity: mcv, tileMap: map }).reason).toBe(DEPLOY_REASONS.ELEVATION_MISMATCH);
        }

        // Occupied by building
        {
            const world = new World();
            const map = makeTileMap();
            const mcv = spawnMcv(world, map, { tx: 10, ty: 10 });
            map.setBuildingOccupancy(999, 11, 11, 1, 1);
            expect(canDeployMcv({ entity: mcv, tileMap: map }).reason).toBe(DEPLOY_REASONS.OCCUPIED_BUILDING);
        }

        // Occupied by another ground unit
        {
            const world = new World();
            const map = makeTileMap();
            const mcv = spawnMcv(world, map, { tx: 10, ty: 10 });
            map.setUnitOccupancy(777, 11, 9, "tracked");
            expect(canDeployMcv({ entity: mcv, tileMap: map }).reason).toBe(DEPLOY_REASONS.OCCUPIED_UNIT);
        }

        // Overhead air unit does NOT block deploy
        {
            const world = new World();
            const map = makeTileMap();
            const mcv = spawnMcv(world, map, { tx: 10, ty: 10 });
            map.setUnitOccupancy(888, 10, 10, "air");
            expect(canDeployMcv({ entity: mcv, tileMap: map }).valid).toBe(true);
        }
    });

    test("preserves fractional health ratio across deploy and pack-up (minimum 1 HP)", () => {
        const world = new World();
        const tileMap = makeTileMap();
        const mcv = spawnMcv(world, tileMap, { tx: 12, ty: 12, maxHp: 600, hp: 300 });

        const { yard } = deployMcvToYard({ world, tileMap, entity: mcv });
        expect(yard.getComponent(HealthComponent).currentHealth).toBe(500);

        yard.getComponent(HealthComponent).currentHealth = 250;
        const { mcv: packed } = packUpYardToMcv({ world, tileMap, entity: yard });
        expect(packed.getComponent(HealthComponent).currentHealth).toBe(150);

        // Near-death 1 HP unit survives deploy
        packed.getComponent(HealthComponent).currentHealth = 1;
        const { yard: yard2 } = deployMcvToYard({ world, tileMap, entity: packed });
        expect(yard2.getComponent(HealthComponent).currentHealth).toBeGreaterThanOrEqual(1);
    });

    test("refuses pack-up while Construction Yard is producing", () => {
        const world = new World();
        const tileMap = makeTileMap();
        const mcv = spawnMcv(world, tileMap, { tx: 10, ty: 10 });
        const { yard } = deployMcvToYard({ world, tileMap, entity: mcv });

        yard.getComponent(BuildingComponent).isProducing = true;
        const blocked = packUpYardToMcv({ world, tileMap, entity: yard });
        expect(blocked.ok).toBe(false);
        expect(blocked.reason).toBe(DEPLOY_REASONS.PRODUCTION_IN_PROGRESS);
        expect(world.entities.has(yard)).toBe(true);

        yard.getComponent(BuildingComponent).isProducing = false;
        expect(packUpYardToMcv({ world, tileMap, entity: yard }).ok).toBe(true);
    });

    test("integrates with CommandSystem COMMAND_TYPES.DEPLOY via McvDeploySystem", () => {
        const world = new World();
        const tileMap = makeTileMap();
        const cmdSystem = new CommandSystem({ defaultPlayerId: "factionA" });
        const deploySystem = new McvDeploySystem(world, { tileMap });
        world.addSystem(deploySystem);

        const mcv = spawnMcv(world, tileMap, { tx: 14, ty: 14, faction: "factionA", unitType: "builder" });
        cmdSystem.enqueue(COMMAND_TYPES.DEPLOY, { entityIds: [mcv.id], deployed: true }, { tick: 1, playerId: "factionA" });
        cmdSystem.processTick(1, { world });

        const deployResults = deploySystem.processCommands();
        expect(deployResults).toHaveLength(1);
        expect(deployResults[0].ok).toBe(true);
        const yard = deployResults[0].yard;
        expect(isConstructionYardEntity(yard)).toBe(true);

        cmdSystem.enqueue(COMMAND_TYPES.DEPLOY, { entityIds: [yard.id], deployed: false }, { tick: 2, playerId: "factionA" });
        cmdSystem.processTick(2, { world });

        const packResults = deploySystem.processCommands();
        expect(packResults).toHaveLength(1);
        expect(packResults[0].ok).toBe(true);
        expect(isMcvEntity(packResults[0].mcv)).toBe(true);
    });
});
