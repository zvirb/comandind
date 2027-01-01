import * as PIXI from "pixi.js";
import { AtlasSprite } from "../../rendering/AtlasSprite.js";
import { RenderingSystem, SpriteComponent, TransformComponent, UnitComponent, World } from "../index.js";

/** Draw one tank whose art is packed at `displayScale`; returns its sprite. */
function draw(displayScale, transform = new TransformComponent(10, 20)) {
    const sprite = new AtlasSprite({
        facings: 1, anchor: [0.5, 0.5], displayScale,
        animations: { idle: { fps: 1, loop: true, team: false, frames: [[0]] } }
    }, new Map([[0, PIXI.Texture.EMPTY]]));
    const world = new World();
    const rendering = new RenderingSystem(world, { addToLayer: () => {} });
    world.addSystem(rendering);
    const entity = world.createEntity();
    entity.addComponent(transform);
    entity.addComponent(new SpriteComponent(sprite));
    world.refreshEntity(entity);
    rendering.render(1);
    return sprite;
}

test("high-resolution art keeps its display scale in a match", () => {
    expect(draw(0.5).scale.x).toBe(0.5);
    expect(draw(undefined).scale.x).toBe(1);
    expect(draw(0.5, new TransformComponent(0, 0, 0, 2, 2)).scale.y).toBe(1);
});

test("a unit that gets out of a transport has its picture again", () => {
    const sprite = new AtlasSprite({
        facings: 1, anchor: [0.5, 0.5], animations: { idle: { fps: 1, loop: true, team: false, frames: [[0]] } }
    }, new Map([[0, PIXI.Texture.EMPTY]]));
    const world = new World();
    const layer = new PIXI.Container();
    world.addSystem(new RenderingSystem(world, { addToLayer: (shown) => layer.addChild(shown) }));
    const soldier = world.createEntity();
    const unit = new UnitComponent("rifle", "a");
    for (const component of [new TransformComponent(0, 0), new SpriteComponent(sprite), unit]) soldier.addComponent(component);
    world.refreshEntity(soldier);

    Object.assign(soldier, { active: false });
    unit.embarkedInId = 7;
    world.refreshEntity(soldier);
    expect(layer.children).toHaveLength(0);

    unit.embarkedInId = null;
    soldier.active = true;
    world.refreshEntity(soldier);
    expect(layer.children).toEqual([sprite]);
    expect(sprite.destroyed).toBe(false);
});
