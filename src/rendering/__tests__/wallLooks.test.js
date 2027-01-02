/** A wall shows the picture that joins what stands beside it (B06). */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { World } from "../../ecs/World.js";
import { BuildingComponent, HealthComponent, SpriteComponent, TransformComponent } from "../../ecs/Component.js";
import { normalizeDefinitions, matchSpriteIds } from "../../data/gameData.js";
import { WALL_SHAPES } from "../../data/wallShapes.js";
import { BuildingLookSystem } from "../BuildingLookSystem.js";

const T = 48;
const buildingDefs = normalizeDefinitions(JSON.parse(fs.readFileSync("public/assets/data/buildings.json", "utf8")));

function setUp(facings = WALL_SHAPES.length) {
    const world = new World();
    const looks = new BuildingLookSystem(world, {
        application: { addToLayer() {} }, textures: { getSpriteConfig: () => null, getFrameTexture: () => PIXI.Texture.EMPTY }, tileSize: T, buildingDefs
    });
    world.addSystem(looks);
    const put = (tx, ty) => {
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent((tx + 0.5) * T, (ty + 0.5) * T));
        const building = new BuildingComponent("blast-wall", "factionA");
        entity.addComponent(building);
        entity.addComponent(new HealthComponent(200));
        const sprite = new SpriteComponent("x");
        sprite.sprite = { spriteDef: { facings }, facing: 0, setFacingIndex(index) { this.facing = index; } };
        entity.addComponent(sprite);
        world.refreshEntity(entity);
        return entity;
    };
    const kindOf = (entity) => WALL_SHAPES[entity.getComponent(SpriteComponent).sprite.facing].kind;
    return { world, looks, put, kindOf };
}

test("straight pieces, corners and ends each show their own picture, and a gap makes new ends", () => {
    const { world, looks, put, kindOf } = setUp();
    const pieces = [put(1, 1), put(2, 1), put(3, 1), put(3, 2), put(3, 3)];
    world.update(1 / 15);
    looks.joinWalls();
    expect(pieces.map(kindOf)).toEqual(["end", "straight", "corner", "straight", "end"]);
    world.removeEntity(pieces[3]);
    world.update(1 / 15);
    looks.joinWalls();
    expect([pieces[2], pieces[4]].map(kindOf)).toEqual(["end", "post"]);
});

test("a wall that has only the old picture is left as it is", () => {
    const { looks, world, put } = setUp(1);
    const pieces = [put(1, 1), put(2, 1)];
    world.update(1 / 15);
    looks.joinWalls();
    expect(pieces.map((entity) => entity.getComponent(SpriteComponent).sprite.facing)).toEqual([0, 0]);
});

test("the joined pictures come first as soon as there are any, and the old one stays behind them", () => {
    const ids = matchSpriteIds("factionA", "blast-wall", buildingDefs.get("blast-wall"));
    expect(ids.indexOf("a-1950-blast-wall-joined")).toBe(0);
    expect(ids).toContain("a-1950-blast-wall");
    expect(matchSpriteIds("factionA", "blast-gate", buildingDefs.get("blast-gate"))[0]).toBe("a-1950-blast-gate");
});
