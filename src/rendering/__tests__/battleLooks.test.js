/** What a match shows of shots, explosions and buildings (C17). */

import fs from "fs";
import * as PIXI from "pixi.js";
import { World } from "../../ecs/World.js";
import { BuildingComponent, SpriteComponent, TransformComponent } from "../../ecs/Component.js";
import { RubbleComponent } from "../../ecs/combat/BuildingDamageSystem.js";
import { WEAPON_EFFECTS } from "../../theme/art.js";
import { BattleEffectsSystem, MAX_EFFECTS } from "../BattleEffectsSystem.js";
import { BuildingLookSystem } from "../BuildingLookSystem.js";
import { buildingPicture, collapseBlasts, damageEffects, explosionPicture, impactPicture, muzzlePicture, shotPicture } from "../effectLooks.js";

const T = 48;
const SHEETS = Object.fromEntries(["fx-explosions", "fx-projectiles", "fx-muzzle-flash", "fx-damage-smoke", "fx-fire", "fx-building-damage"]
    .map((id) => {
        const { anchor, animations } = JSON.parse(fs.readFileSync(`art/shared/${id}/sprite.json`, "utf8"));
        return [id, { anchor, animations }];
    }));

function setup(options = {}) {
    const world = new World();
    const layers = { effects: new PIXI.Container(), buildings: new PIXI.Container() };
    const application = { addToLayer: (child, name) => layers[name].addChild(child) };
    const drawn = [];
    const textures = {
        getSpriteConfig: (id) => SHEETS_CONFIG[id] ?? null,
        getFrameTexture: (...args) => { drawn.push(args); return PIXI.Texture.EMPTY; }
    };
    const shots = [];
    const effects = new BattleEffectsSystem(world, {
        application, textures, projectiles: { getActiveProjectiles: () => shots }, tileSize: T, ...options
    });
    const looks = new BuildingLookSystem(world, { application, textures, tileSize: T });
    world.addSystem(effects);
    world.addSystem(looks);
    const visible = () => effects.sprites.filter((sprite) => sprite.visible);
    const step = (steps = 1) => {
        for (let i = 0; i < steps; i++) world.update(1 / 15);
        drawn.length = 0;
        world.render(1);
    };
    return { world, effects, looks, layers, drawn, shots, visible, step };
}

const frames = (count) => [Array.from({ length: count }, (_, i) => i)];
const SHEETS_CONFIG = Object.fromEntries(Object.entries({
    "fx-explosions": { "ground-small": 6, "ground-medium": 8, "ground-large": 10, "air-small": 6 },
    "fx-projectiles": { "rocket-trail": 3 },
    "fx-muzzle-flash": { ballistic: 2 },
    "fx-damage-smoke": { thin: 8, heavy: 8 },
    "fx-fire": { small: 6, large: 6 },
    "fx-building-damage": { rubble: 1 }
}).map(([id, animations]) => [id, {
    anchor: [0.5, 0.5], animations: Object.fromEntries(Object.entries(animations).map(([name, count]) => [name, { frames: frames(count), fps: 10 }]))
}]));

const attacker = (x) => {
    const parts = { TransformComponent: { x, y: 0 } };
    return { getComponent: (type) => parts[type.name] };
};
const instant = { id: "machine-gun", projectile: { type: "instant" } };
const fire = (effects, weapon = instant) => {
    effects.shotFired({ type: weapon.projectile.type, weapon, attacker: attacker(0), x: 0, y: 0, targetX: 400, targetY: 0 });
    if (weapon.projectile.type === "instant") effects.shotLanded({ type: "instant", weapon, x: 400, y: 0 });
};

test("every weapon's pictures are drawn in the sheets", () => {
    const has = ({ id, animation, frame }) => {
        const list = SHEETS[id].animations[animation];
        return Boolean(list) && (frame === null || frame === undefined || frame >= 0);
    };
    for (const id of Object.keys(WEAPON_EFFECTS)) {
        const weapon = { id };
        expect([id, has(shotPicture(weapon)), has(impactPicture(weapon))]).toEqual([id, true, true]);
        const flash = muzzlePicture(weapon);
        expect(flash === null).toBe(id === "bomb");
        if (flash) expect([id, has(flash)]).toEqual([id, true]);
    }
    expect(shotPicture({ id: "new-gun", projectile: { type: "homing" } }).animation).toBe("rocket-trail");
    for (const size of ["small", "medium", "large", "huge"]) expect(has(explosionPicture(size))).toBe(true);
});

test("a bullet flashes and streaks first, and sparks when it arrives", () => {
    const { effects, drawn, step } = setup();
    fire(effects);
    step();
    expect(drawn.map(([id]) => id).sort()).toEqual(["fx-muzzle-flash", "fx-projectiles"]);
    expect(drawn.find(([id]) => id === "fx-muzzle-flash")[3]).toBe(4); // to the right, of 16 facings
    step(2);
    expect(drawn.map(([id]) => id)).toEqual(["fx-explosions"]);
    step(10);
    expect(drawn).toEqual([]);
});

test("a rocket flies above the ground until the engine lands it, and nothing moves in a paused match", () => {
    const { shots, visible, step, world } = setup();
    shots.push({ weapon: { id: "rocket" }, startX: 0, startY: 0, x: 200, y: 0, z: 30, vx: 480, vy: 0, speedPx: 480, rotation: 0.5 });
    step();
    expect(visible()).toHaveLength(1);
    expect(visible()[0]).toMatchObject({ x: 200, y: -30, rotation: 0.5 });
    world.render(0);
    expect(visible()[0].x).toBeCloseTo(200 - 480 / 15);
    shots.length = 0;
    world.render(0);
    expect(visible()).toHaveLength(0);
});

test("at most 200 effects, and sparks give way to explosions", () => {
    const { effects } = setup();
    for (let i = 0; i < 300; i++) fire(effects);
    expect(effects.effects).toHaveLength(MAX_EFFECTS);
    for (let i = 0; i < 50; i++) effects.add({ picture: explosionPicture("large"), x: 0, y: 0, ms: 1000 });
    expect(effects.effects).toHaveLength(MAX_EFFECTS);
    expect(effects.effects.filter(({ picture }) => picture.animation === "ground-large")).toHaveLength(50);
});

test("reduced motion leaves the white flash out", () => {
    for (const [reducedMotion, first] of [[false, 0], [true, 1]]) {
        const { effects, drawn, step } = setup({ reducedMotion });
        effects.add({ picture: explosionPicture("large"), x: 0, y: 0, ms: 1400 });
        step();
        expect(drawn[0][2]).toBe(first);
    }
});

test("a small building falls in one explosion, a large one in several", () => {
    expect(collapseBlasts(1, "large", 2 * T, 2 * T, T)).toEqual([{ x: 0, y: 0, delay: 0, size: "large" }]);
    const blasts = collapseBlasts(1, "huge", 5 * T, 5 * T, T);
    expect(blasts).toHaveLength(6);
    expect(blasts).toEqual(collapseBlasts(1, "huge", 5 * T, 5 * T, T));
    for (const { x, y } of blasts) expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThan(2.5 * T);
});

test("what a building shows: stages first, then damage, then power", () => {
    expect([0, 0.5, 1].map((constructionProgress) => buildingPicture({ constructing: true, constructionProgress, damageState: "critical" }).frame)).toEqual([0, 4, 7]);
    expect(buildingPicture({ damageState: "critical", powered: false }).animation).toBe("critical");
    expect(buildingPicture({ damageState: "intact", powered: false }).animation).toBe("unpowered");
    expect(buildingPicture({}).animation).toBe("idle");
    const count = (state, tiles) => damageEffects(7, { damageState: state }, tiles * T, tiles * T, T).map(({ id }) => id);
    expect(count("intact", 2)).toEqual([]);
    expect(count("damaged", 2)).toEqual(["fx-damage-smoke"]);
    expect(count("critical", 2).filter((id) => id === "fx-fire")).toHaveLength(2);
});

test("smoke comes and goes with the damage, and rubble with its time", () => {
    const { world, looks, layers, step } = setup();
    const entity = world.createEntity();
    const building = new BuildingComponent("factory", "factionA");
    Object.assign(building, { footprintWidth: 5 * T, footprintHeight: 5 * T });
    const sprite = new PIXI.Sprite();
    const spriteComponent = new SpriteComponent(sprite);
    spriteComponent.sprite = sprite;
    entity.addComponent(new TransformComponent(100, 100));
    entity.addComponent(spriteComponent);
    entity.addComponent(building);
    world.refreshEntity(entity);
    const plumes = () => looks.container.children.length;
    step(); // a new building that was never hit has no damage state yet
    expect(plumes()).toBe(0);
    // A placeholder has no stages, so it turns solid
    Object.assign(building, { constructing: true, constructionProgress: 0.5 });
    step();
    expect(spriteComponent.alpha).toBeCloseTo(0.65);
    building.constructing = false;
    step();
    expect([spriteComponent.alpha, plumes()]).toEqual([1, 0]);
    building.damageState = "critical";
    step();
    expect(plumes()).toBe(8);
    building.damageState = "damaged";
    step();
    expect(plumes()).toBe(2);
    entity.active = false;
    step();
    expect(plumes()).toBe(0);

    const ruin = world.createEntity();
    ruin.addComponent(new TransformComponent(100, 100));
    ruin.addComponent(new RubbleComponent("factory", "factionA", 5 * T, 5 * T, world.simTimeMs, 6000));
    world.refreshEntity(ruin);
    step();
    expect(layers.buildings.children).toHaveLength(1);
    const [heap] = layers.buildings.children;
    expect(heap.alpha).toBe(1);
    step(68);
    expect(heap.alpha).toBeLessThan(0.6);
    ruin.active = false;
    step();
    expect(layers.buildings.children).toHaveLength(0);
});
