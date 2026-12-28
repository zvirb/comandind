import fs from "fs";
import path from "path";
import { World } from "../../World.js";
import { BuildingComponent, TransformComponent } from "../../Component.js";
import { ResourceNodeComponent } from "../../ResourceComponents.js";
import { TileMap, TERRAIN } from "../../../map/TileMap.js";
import { requiresMineForResource } from "../../../game/resources.js";
import {
    RESOURCE_STAGE_COUNT,
    CRYSTAL_VARIANTS,
    computeResourceStage,
    BlossomTreeComponent,
    ResourceFieldSystem
} from "../index.js";

const rulesJson = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, "../../../../public/assets/data/rules.json"), "utf8")
);

describe("EC01 crystal rules and resource deposit requirements", () => {
    test("crystal requiresMine is false in rules.json and code; steel/copper/concrete/diesel require a mine", () => {
        expect(rulesJson.resources.crystal.requiresMine).toBe(false);
        expect(requiresMineForResource("crystal")).toBe(false);

        for (const id of ["steel", "copper", "concrete", "diesel"]) {
            expect(rulesJson.resources[id].requiresMine).toBe(true);
            expect(requiresMineForResource(id)).toBe(true);
        }

        const crystalNode = new ResourceNodeComponent("crystal", 200, 25);
        expect(crystalNode.requiresMine).toBe(false);
        expect(crystalNode.canHarvest()).toBe(true);
        expect(crystalNode.harvest(25)).toBe(25);

        const steelNode = new ResourceNodeComponent("steel", 200, 25);
        expect(steelNode.requiresMine).toBe(true);
        expect(steelNode.canHarvest()).toBe(false);
        expect(steelNode.harvest(25)).toBe(0);
    });
});

describe("EC01 stage-by-stage depletion", () => {
    test("computeResourceStage returns 0 when empty and scales across 12 stages", () => {
        expect(RESOURCE_STAGE_COUNT).toBe(12);
        expect(computeResourceStage(0, 120)).toBe(0);
        expect(computeResourceStage(-5, 120)).toBe(0);
        expect(computeResourceStage(120, 0)).toBe(0);
        expect(computeResourceStage(1, 120)).toBe(1);
        expect(computeResourceStage(60, 120)).toBe(6);
        expect(computeResourceStage(120, 120)).toBe(12);
    });

    test("harvesting steps ResourceNodeComponent.stage down to 0 and depletes cleanly", () => {
        const node = new ResourceNodeComponent("crystal", 120, 30);
        expect(node.stage).toBe(12);

        expect(node.harvest(30)).toBe(30);
        expect(node.currentAmount).toBe(90);
        expect(node.stage).toBe(9);

        expect(node.harvest(30)).toBe(30);
        expect(node.currentAmount).toBe(60);
        expect(node.stage).toBe(6);

        expect(node.harvest(30)).toBe(30);
        expect(node.currentAmount).toBe(30);
        expect(node.stage).toBe(3);

        expect(node.harvest(30)).toBe(30);
        expect(node.currentAmount).toBe(0);
        expect(node.stage).toBe(0);
        expect(node.depleted).toBe(true);
        expect(node.canHarvest()).toBe(false);
    });
});

describe("EC01 ResourceFieldSystem and Blossom Tree regrowth (Q07 / Q08)", () => {
    test("partially harvested green crystals regrow while rich blue crystals never regrow", () => {
        const world = new World();
        world.addSystem(new ResourceFieldSystem(world));

        const greenEnt = world.createEntity();
        greenEnt.addComponent(new TransformComponent(48, 48));
        const greenNode = new ResourceNodeComponent("crystal", CRYSTAL_VARIANTS.green.maxAmount, CRYSTAL_VARIANTS.green.harvestRate, {
            variant: "green",
            regenerationRate: CRYSTAL_VARIANTS.green.regrowPerSecond
        });
        greenEnt.addComponent(greenNode);
        world.refreshEntity(greenEnt);

        const blueEnt = world.createEntity();
        blueEnt.addComponent(new TransformComponent(144, 48));
        const blueNode = new ResourceNodeComponent("crystal", CRYSTAL_VARIANTS.blue.maxAmount, CRYSTAL_VARIANTS.blue.harvestRate, {
            variant: "blue"
        });
        blueEnt.addComponent(blueNode);
        world.refreshEntity(blueEnt);

        expect(blueNode.rich).toBe(true);
        expect(blueNode.regrows).toBe(false);

        greenNode.harvest(100);
        blueNode.harvest(200);
        expect(greenNode.currentAmount).toBe(100);
        expect(blueNode.currentAmount).toBe(200);

        world.update(10); // 10 seconds -> +20 on green, +0 on blue
        expect(greenNode.currentAmount).toBe(120);
        expect(greenNode.stage).toBe(computeResourceStage(120, 200));
        expect(blueNode.currentAmount).toBe(200);

        world.update(100); // clamps at maxAmount
        expect(greenNode.currentAmount).toBe(200);
        expect(greenNode.stage).toBe(12);
        expect(blueNode.currentAmount).toBe(200);
    });

    test("depleted green node does not self-revive without a Blossom Tree, but revives and spreads with one", () => {
        const world = new World();
        const tileSize = 48;
        const tileMap = new TileMap({ width: 8, height: 8, tileSize });
        // Block the very first candidate tile (-1, -1 relative to (3,3) -> (2,2)) with water
        tileMap.setTerrain(2, 2, TERRAIN.WATER);

        const seeded = [];
        const sys = new ResourceFieldSystem(world, {
            tileMap,
            tileSize,
            onSeedCrystal: (info) => seeded.push(info)
        });
        world.addSystem(sys);

        const greenEnt = world.createEntity();
        greenEnt.addComponent(new TransformComponent(3.5 * tileSize, 3.5 * tileSize));
        const greenNode = new ResourceNodeComponent("crystal", 100, 25, { variant: "green", regenerationRate: 2 });
        greenEnt.addComponent(greenNode);
        world.refreshEntity(greenEnt);

        // Drain to 0 without a Blossom Tree -> stays depleted
        greenNode.harvest(100);
        expect(greenNode.depleted).toBe(true);
        world.update(10);
        expect(greenNode.currentAmount).toBe(0);
        expect(greenNode.depleted).toBe(true);

        // Rich blue nearby must never be revived by Blossom Tree
        const blueEnt = world.createEntity();
        blueEnt.addComponent(new TransformComponent(4.5 * tileSize, 3.5 * tileSize));
        const blueNode = new ResourceNodeComponent("crystal", 200, 50, { variant: "blue" });
        blueEnt.addComponent(blueNode);
        blueNode.harvest(200);
        world.refreshEntity(blueEnt);

        // Add a Blossom Tree at tile (3, 3)
        const treeEnt = world.createEntity();
        treeEnt.addComponent(new TransformComponent(3.5 * tileSize, 3.5 * tileSize));
        const tree = new BlossomTreeComponent({
            seedIntervalMs: 5000,
            seedAmount: 25,
            regrowBoostPerSecond: 3,
            radiusTiles: 2,
            tileSize
        });
        treeEnt.addComponent(tree);
        world.refreshEntity(treeEnt);

        // Advance 5s -> triggers 1 pulse, reviving depleted green node & seeding an adjacent passable tile
        world.update(5);
        expect(tree.pulses).toBe(1);
        expect(greenNode.currentAmount).toBe(25);
        expect(greenNode.depleted).toBe(false);
        expect(greenNode.stage).toBe(3);
        expect(blueNode.currentAmount).toBe(0);
        expect(blueNode.depleted).toBe(true);

        expect(seeded).toHaveLength(1);
        // Should skip blocked (2,2) and occupied (3,3) and (4,3)
        expect(seeded[0]).toMatchObject({ tx: 3, ty: 2, amount: 25 });
    });

    test("getRegrowthMultiplier scales regrowth and Blossom Tree seeding", () => {
        const world = new World();
        world.addSystem(new ResourceFieldSystem(world, { getRegrowthMultiplier: () => 0.5 }));

        const greenEnt = world.createEntity();
        greenEnt.addComponent(new TransformComponent(0, 0));
        const greenNode = new ResourceNodeComponent("crystal", 200, 25, { variant: "green", regenerationRate: 4 });
        greenEnt.addComponent(greenNode);
        world.refreshEntity(greenEnt);

        greenNode.harvest(100);
        world.update(10); // 4 * 0.5 * 10 = +20
        expect(greenNode.currentAmount).toBe(120);
    });

    test("a building clears the crystals under it, and a Blossom Tree beside it never brings them back", () => {
        const world = new World();
        const tileSize = 48;
        const tileMap = new TileMap({ width: 12, height: 12, tileSize });
        const cleared = [];
        const seeded = [];
        const plant = (tx, ty) => {
            const entity = world.createEntity();
            entity.addComponent(new TransformComponent((tx + 0.5) * tileSize, (ty + 0.5) * tileSize));
            entity.addComponent(new ResourceNodeComponent("crystal", 100, 25, { variant: "green", regenerationRate: 2 }));
            return world.refreshEntity(entity);
        };
        world.addSystem(new ResourceFieldSystem(world, {
            tileMap,
            tileSize,
            onClearCrystal: ({ x, y }) => cleared.push([Math.floor(x / tileSize), Math.floor(y / tileSize)]),
            onSeedCrystal: ({ tx, ty }) => {
                seeded.push([tx, ty]);
                plant(tx, ty);
            }
        }));
        plant(6, 5).getComponent(ResourceNodeComponent).harvest(100);
        const beside = plant(8, 5);
        const tree = world.createEntity();
        tree.addComponent(new TransformComponent(4.5 * tileSize, 5.5 * tileSize));
        tree.addComponent(new BlossomTreeComponent({ tileSize }));
        world.refreshEntity(tree);

        // Tiles 5 to 7 on both sides; tracks and pipes don't stand in the building grid, so this one doesn't either
        const building = world.createEntity();
        building.addComponent(new TransformComponent(6.5 * tileSize, 6.5 * tileSize));
        const component = new BuildingComponent("power", "factionA");
        Object.assign(component, { footprintWidth: 3 * tileSize, footprintHeight: 3 * tileSize });
        building.addComponent(component);
        world.refreshEntity(building);

        for (let i = 0; i < 200; i++) world.update(1);
        expect(cleared).toEqual([[6, 5]]);
        expect(beside.active).toBe(true);
        expect(seeded.length).toBeGreaterThan(5);
        expect(seeded.filter(([tx, ty]) => tx >= 5 && tx <= 7 && ty >= 5 && ty <= 7)).toEqual([]);
    });
});
