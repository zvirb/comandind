import * as PIXI from "pixi.js";
import { AtlasSprite } from "../../rendering/AtlasSprite.js";
import { RenderingSystem, SpriteComponent, TransformComponent, World } from "../index.js";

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
