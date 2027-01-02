/** What a match shows of shots, explosions and buildings (C17). */

import fs from "fs";
import * as PIXI from "pixi.js";
import { World } from "../../ecs/World.js";
import { BuildingComponent, SpriteComponent, TransformComponent } from "../../ecs/Component.js";
import { RubbleComponent } from "../../ecs/combat/BuildingDamageSystem.js";
import { WEAPON_EFFECTS } from "../../theme/art.js";
import { BattleEffectsSystem, MAX_EFFECTS } from "../BattleEffectsSystem.js";
import { AtlasSprite } from "../AtlasSprite.js";
import { SteppedValue } from "../steppedValue.js";
import { BuildingLookSystem } from "../BuildingLookSystem.js";
import { TRAILS, buildingPicture, collapseBlasts, damageEffects, explosionPicture, impactPicture, muzzlePicture, pieceAt, puffPicture, shotPicture, trailOf } from "../effectLooks.js";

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
    "fx-explosions": { glow: 1, ...Object.fromEntries([1, 2, 3, 4].flatMap((i) => [[`ground-small-${i}`, 12], [`ground-large-${i}`, 20], [`ground-huge-${i}`, 26]])) },
    "fx-projectiles": { rocket: 4, "artillery-lob": 1, tracer: 3, ...Object.fromEntries([1, 2, 3, 4].map((i) => [`puff-${i}`, 10])) },
    "fx-muzzle-flash": Object.fromEntries([1, 2, 3, 4].flatMap((i) => [[`ballistic-${i}`, 3], [`explosive-small-${i}`, 12]])),
    "fx-damage-smoke": Object.fromEntries([1, 2, 3, 4].flatMap((i) => [[`thin-${i}`, 8], [`heavy-${i}`, 8]])),
    "fx-fire": Object.fromEntries([1, 2, 3, 4].flatMap((i) => [[`small-${i}`, 6], [`large-${i}`, 6]])),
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
        for (let pick = 0; flash && pick < 12; pick++) expect([id, pick, has(muzzlePicture(weapon, pick))]).toEqual([id, pick, true]);
    }
    for (let pick = 0; pick < 12; pick++) expect(has(puffPicture(pick))).toBe(true);
    expect(shotPicture({ id: "new-gun", projectile: { type: "homing" } }).animation).toBe("rocket");
    for (const size of ["small", "medium", "large", "huge"]) {
        for (const kind of { small: ["ground", "fire", "air"], medium: ["ground", "fire"] }[size] ?? ["fire"]) {
            const versions = new Set();
            for (let pick = 0; pick < 12; pick++) {
                const picture = explosionPicture(size, { kind, pick });
                expect([picture.animation, has(picture)]).toEqual([picture.animation, true]);
                versions.add(picture.animation);
            }
            expect(versions.size).toBeGreaterThanOrEqual(3);
            // None is drawn that the game never shows
            const drawn = Object.keys(SHEETS["fx-explosions"].animations).filter((name) => name.replace(/-\d+$/, "") === [...versions][0].replace(/-\d+$/, ""));
            expect(drawn.sort()).toEqual([...versions].sort());
        }
    }
    for (let seed = 0; seed < 40; seed++) {
        for (const damageState of ["damaged", "critical"]) {
            for (const part of damageEffects(seed, { damageState }, 5 * T, 5 * T, T)) expect([part.animation, has(part)]).toEqual([part.animation, true]);
        }
    }
});

test("a bullet flashes and streaks first, and sparks when it arrives", () => {
    const { effects, drawn, step, visible } = setup();
    effects.shotFired({ type: "instant", weapon: instant, attacker: attacker(0), x: 0, y: 0, targetX: 0, targetY: 400 });
    step();
    // Both are drawn pointing to the right, so they turn with the shot
    expect(visible().map(({ rotation }) => rotation)).toEqual([Math.PI / 2, Math.PI / 2]);
    step(3);
    fire(effects);
    step();
    expect(drawn.map(([id]) => id).sort()).toEqual(["fx-muzzle-flash", "fx-projectiles"]);
    step(2);
    expect(drawn.map(([id]) => id)).toEqual(["fx-explosions"]);
    step(10);
    expect(drawn).toEqual([]);
});

test("a cannon lights the ground for a moment, and its smoke stays longer", () => {
    const { effects, drawn, step } = setup();
    fire(effects, { id: "main-cannon", projectile: { type: "ballistic" } });
    const names = () => drawn.map(([, animation]) => animation.replace(/-\d$/, ""));
    step();
    expect(names()).toEqual(["glow", "explosive-small", "ground-small"]); // with dust below it (C34)
    step(3);
    expect(names()).toEqual(["explosive-small", "ground-small"]);
    step(5);
    expect(names()).toEqual([]);
});

const cameraAt = (scale) => ({ x: -1000, y: -1000, screenWidth: 4000, screenHeight: 4000, scale });
const trails = (effects) => effects.trails.filter(({ visible }) => visible)
    .map(({ scale, texture, tint, x, y, rotation }) => ({ long: scale.x * (texture.width || 1), wide: scale.y * (texture.height || 1), tint, x, y, rotation }));

test("a shot has a bright trail along its way, at least 10 px long and 2 px wide on the screen at any zoom (C34)", () => {
    for (const scale of [0.35, 0.5, 0.75, 1, 2]) {
        for (const id of ["main-cannon", "rocket", "artillery-shell"]) {
            const { effects, shots, step } = setup({ camera: cameraAt(scale) });
            shots.push(flying({ weapon: { id }, rotation: 0 }));
            step();
            const [edge, tail, head] = trails(effects);
            expect(tail).toMatchObject({ tint: trailOf({ id }).tint, x: 200, y: 0, rotation: 0 }); // exactly where the shot is
            expect(tail.long * scale).toBeGreaterThanOrEqual(10);
            expect(tail.wide * scale).toBeGreaterThanOrEqual(2);
            expect(edge.wide).toBeGreaterThan(tail.wide);
            expect(head.long).toBeLessThan(tail.long);
        }
        const { effects, step, world } = setup({ camera: cameraAt(scale) });
        fire(effects);
        step();
        world.render(1);
        const tail = trails(effects)[1];
        expect(tail.tint).toBe(TRAILS.bullet.tint);
        expect(tail.long * scale).toBeGreaterThanOrEqual(10);
        expect(tail.wide * scale).toBeGreaterThanOrEqual(2);
    }
});

test("bullets, shells, rockets and beams have trails of their own, and bombs and flames none (C34)", () => {
    const kinds = ["rifle", "main-cannon", "rocket", "beam"].map((id) => trailOf({ id }));
    expect(new Set(kinds).size).toBe(4);
    expect(new Set(kinds.map(({ tint }) => tint)).size).toBe(4);
    for (const id of ["bomb", "flamethrower", "chem-sprayer-jet", "shore-torpedo", "petrol-bomb"]) expect([id, trailOf({ id })]).toEqual([id, null]);
});

test("a soldier's trail shows for every third shot, a vehicle's for each, and hits come as before (C34)", () => {
    const shoot = (unitClass) => {
        const { effects } = setup();
        const unit = { id: 7, getComponent: (type) => (type.name === "UnitComponent" ? { unitClass } : type.name === "TransformComponent" ? { x: 0, y: 0 } : undefined) };
        for (let i = 0; i < 9; i++) {
            effects.shotFired({ type: "instant", weapon: instant, attacker: unit, x: 0, y: 0, targetX: 400, targetY: 0 });
            effects.shotLanded({ type: "instant", weapon: instant, x: 400, y: 0 });
        }
        const streaks = effects.effects.filter(({ toX }) => toX !== undefined);
        const hits = effects.effects.filter(({ picture }) => picture?.id === "fx-explosions");
        expect([streaks.length, hits.length]).toEqual([9, 9]);
        return streaks.filter(({ trail }) => trail).length;
    };
    expect(shoot("infantry")).toBe(3);
    expect(shoot("vehicle")).toBe(9);
});

test("a gun's flash keeps a size on the screen that can be seen (C34)", () => {
    const sizeOf = (scale, weapon) => {
        const { effects, step, visible } = setup({ camera: cameraAt(scale) });
        fire(effects, weapon);
        step();
        return visible().map((sprite) => sprite.scale.x);
    };
    expect(Math.max(...sizeOf(0.35, instant))).toBeGreaterThan(Math.max(...sizeOf(1, instant)));
    expect(sizeOf(2, instant)).toEqual(sizeOf(1, instant));
});

const flying = (more) => ({ startX: 0, startY: 0, x: 200, y: 0, z: 0, vx: 480, vy: 0, speedPx: 480, rotation: 0, traveled: 200, totalDistance: 400, peakHeight: 0, ...more });

test("a lobbed shell points up, then down, over its shadow, and nothing moves in a paused match", () => {
    const { shots, visible, step, world } = setup();
    const shot = flying({ weapon: { id: "artillery-shell" }, x: 100, traveled: 100, z: 45, peakHeight: 60 });
    shots.push(shot);
    step();
    const [shadow, shell] = visible();
    expect(shadow).toMatchObject({ x: 100, y: 0, tint: 0 });
    expect(shell).toMatchObject({ x: 100, y: -45 });
    expect(shell.rotation).toBeLessThan(0);
    Object.assign(shot, { x: 300, traveled: 300 });
    world.render(0);
    expect(visible()[1].rotation).toBeGreaterThan(0);
    expect(visible()[1].x).toBeCloseTo(300 - 480 / 15);
    shots.length = 0;
    world.render(0);
    expect(visible()).toHaveLength(0);
});

test("a rocket leaves smoke behind it that clears, with a limit", () => {
    const { effects, shots, visible, step, drawn } = setup();
    shots.push(flying({ weapon: { id: "rocket" } }));
    step();
    const puffs = () => drawn.filter(([, animation]) => animation.startsWith("puff")).length;
    expect(puffs()).toBeGreaterThanOrEqual(2);
    expect(visible().at(-1)).toMatchObject({ x: 200, y: 0 });
    for (const { x } of effects.puffs) expect(x).toBeLessThan(200);
    for (let i = 0; i < 200; i++) shots.push(flying({ weapon: { id: "rocket" } }));
    step();
    expect(effects.puffs).toHaveLength(400);
    shots.length = 0;
    step(12);
    expect(visible()).toHaveLength(0);
});

test("at most 200 effects, and sparks give way to explosions", () => {
    const { effects } = setup();
    for (let i = 0; i < 300; i++) fire(effects);
    expect(effects.effects).toHaveLength(MAX_EFFECTS);
    for (let i = 0; i < 50; i++) effects.add({ picture: explosionPicture("large"), x: 0, y: 0, ms: 1000 });
    expect(effects.effects).toHaveLength(MAX_EFFECTS);
    expect(effects.effects.filter(({ picture }) => picture.animation.startsWith("ground-large"))).toHaveLength(50);
});

test("reduced motion leaves the white flash out", () => {
    for (const [reducedMotion, first] of [[false, 0], [true, 1]]) {
        const { effects, drawn, step } = setup({ reducedMotion });
        effects.add({ picture: explosionPicture("large"), x: 0, y: 0, ms: 1400 });
        step();
        expect(drawn[0][2]).toBe(first);
    }
});

test("an explosion lights the ground and throws pieces, unless motion is reduced", () => {
    for (const [reducedMotion, thrown] of [[false, 10], [true, 0]]) {
        const { effects, drawn, step, visible } = setup({ reducedMotion });
        effects.buildingFell({ entity: { id: 1 }, x: 0, y: 0, explosionSize: "large", footprintWidth: 2 * T, footprintHeight: 2 * T });
        step(2);
        expect(drawn.map(([, animation]) => animation.replace(/-\d$/, ""))).toEqual(["glow", "ground-large"]);
        expect(visible()).toHaveLength(2 + thrown);
        expect(visible()[0].blendMode).toBe("add");
        step(25);
        expect(visible()).toHaveLength(0);
        // A sprite that was a piece or a glow shows a plain picture afterwards
        effects.add({ picture: explosionPicture("large"), x: 0, y: 0, ms: 1400 });
        step();
        expect(visible()[0]).toMatchObject({ blendMode: "normal", tint: 0xffffff, alpha: 1 });
    }
});

test("pieces fly out of the middle, stay near the explosion and are gone before it ends", () => {
    const size = { radius: 44, clear: 1400 };
    for (let i = 0; i < 20; i++) {
        expect(Math.hypot(pieceAt(3, i, 0, size).x, pieceAt(3, i, 0, size).y)).toBeCloseTo(0);
        for (let age = 0; age < 1400; age += 50) {
            const piece = pieceAt(3, i, age, size);
            if (piece) expect(Math.hypot(piece.x, piece.y)).toBeLessThan(44 * 3);
        }
        expect(pieceAt(3, i, 1200, size)).toBeNull();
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

test("a number that changes once per match step is read evenly in between", () => {
    const progress = new SteppedValue();
    expect(progress.at(0.2, 1, 0.5)).toBe(0.2); // nothing before it yet
    expect([0, 0.25, 0.5, 1].map((part) => progress.at(0.4, 2, part))).toEqual([0.2, 0.25, 0.30000000000000004, 0.4].map((n) => expect.closeTo(n)));
    expect(progress.at(0.4, 3, 0.1)).toBeCloseTo(0.4); // it stood still, as on hold
});

test("a rising building fades from stage to stage without a jump or a hole", () => {
    const { world, looks, layers } = setup();
    const entity = world.createEntity();
    const building = Object.assign(new BuildingComponent("factory", "factionA"), { constructing: true, constructionProgress: 0 });
    const animations = { idle: { fps: 6, loop: true, frames: [[8]] }, build: { fps: 5, loop: false, frames: frames(8) } };
    const textures = new Map(Array.from({ length: 9 }, (_, i) => [i, new PIXI.Texture()]));
    const sprite = new AtlasSprite({ anchor: [0.5, 0.7], facings: 1, displayScale: 0.5, animations }, textures);
    layers.buildings.addChild(sprite);
    const spriteComponent = Object.assign(new SpriteComponent(sprite), { sprite });
    entity.addComponent(new TransformComponent(100, 100));
    entity.addComponent(spriteComponent);
    entity.addComponent(building);
    world.refreshEntity(entity);
    world.render(1);

    // How much of each of the eight pictures shows
    const weights = () => {
        const { next, before } = looks.rising.get(entity);
        const seen = Array(8).fill(0);
        seen[sprite.currentFrame] = 1;
        if (next.visible) seen[next.currentFrame] = next.alpha;
        if (before.visible) seen[before.currentFrame] = before.alpha;
        return seen;
    };
    let shown = weights();
    expect(shown).toEqual([1, 0, 0, 0, 0, 0, 0, 0]);
    let largest = 0;
    for (let tick = 1; tick <= 36; tick++) {
        world.tick = tick;
        building.constructionProgress = tick / 36;
        for (const part of [0, 0.25, 0.5, 0.75, 1]) {
            world.render(part);
            const now = weights();
            expect(Math.max(...now)).toBe(1); // one picture is always solid
            largest = Math.max(largest, ...now.map((weight, i) => Math.abs(weight - shown[i])));
            shown = now;
        }
    }
    expect(largest).toBeLessThan(0.07);
    expect(shown).toEqual([0, 0, 0, 0, 0, 0, 0, 1]); // the finished building
    const { next, before } = looks.rising.get(entity);
    expect(layers.buildings.getChildIndex(before)).toBeLessThan(layers.buildings.getChildIndex(sprite));

    building.constructing = false;
    world.render(1);
    expect([next.destroyed, before.destroyed, looks.rising.size, sprite.animation]).toEqual([true, true, 0, "idle"]);
});
