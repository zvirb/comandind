/** People on foot in a match: running, stopping, turning, aiming and falling. */

import * as PIXI from "pixi.js";
import { HealthComponent, SpriteComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { World } from "../../ecs/World.js";
import { STRIDE, applyWalkPose } from "../../../scripts/art/hd/infantry-rig.mjs";
import { UNIT_SPECS } from "../../../scripts/art/unitCatalog.js";
import { AtlasSprite } from "../AtlasSprite.js";
import { InfantryLookSystem } from "../InfantryLookSystem.js";
import { STRIDE_PX, advanceMotion, motionPicture, startMotion } from "../infantryMotion.js";

const FRAME = 1000 / 60;
const SHEET = { idle: 4, move: 12, aim: 2, fire: 3, death: 6 };
const count = (name) => SHEET[name] ?? 0;

/** Play `frames` screen frames and list what shows. */
function play(motion, frames, state) {
    const shown = [];
    for (let i = 0; i < frames; i++) {
        advanceMotion(motion, { x: motion.x, y: motion.y, course: motion.course, now: motion.now + FRAME, ...state?.(motion) });
        shown.push(motionPicture(motion, count));
    }
    return shown;
}
const start = (options) => startMotion({ x: 0, y: 0, heading: 0, now: 1000, ...options });
const runEast = (motion) => ({ x: motion.x + 50 * FRAME / 1000 });
const names = (shown) => [...new Set(shown.map(({ animation }) => animation))];

describe("infantryMotion", () => {
    test("someone who stands still doesn't march on the spot", () => {
        expect(names(play(start(), 120))).toEqual(["idle"]);
    });

    test("every running picture shows in turn, one cycle per stride", () => {
        const motion = start();
        const frames = play(motion, Math.ceil(STRIDE_PX / 50 * 60 * 3.2), runEast).map(({ frame }) => frame);
        for (let i = 1; i < frames.length; i++) expect([0, 1]).toContain((frames[i] - frames[i - 1] + 12) % 12);
        expect(new Set(frames).size).toBe(12);
        expect(frames.filter((frame, i) => i > 0 && frame < frames[i - 1])).toHaveLength(3);
    });

    test("twice as fast means twice the steps, so feet don't slide", () => {
        const [slow, fast] = [start(), start()];
        const turns = (motion, step) => {
            let sum = 0;
            for (let i = 0; i < 60; i++) {
                const before = motion.phase;
                play(motion, 1, (m) => ({ x: m.x + step }));
                sum += (motion.phase - before + 1) % 1;
            }
            return sum;
        };
        expect(turns(fast, 1.2) / turns(slow, 0.6)).toBeCloseTo(2);
    });

    test("they stop running soon after they arrive, and hold still while paused", () => {
        const motion = start();
        play(motion, 30, runEast);
        expect(play(motion, 10).at(-1).animation).toBe("idle");
        play(motion, 5, runEast);
        const before = { ...motion };
        advanceMotion(motion, { x: motion.x, y: motion.y, course: 0, now: motion.now });
        expect(motion).toEqual(before);
    });

    test("they turn the short way round and don't snap", () => {
        const motion = start({ heading: Math.PI * 0.9 });
        const headings = [];
        play(motion, 30, () => { headings.push(motion.heading); return { course: -Math.PI * 0.9 }; });
        expect(motion.heading).toBeCloseTo(-Math.PI * 0.9);
        expect(Math.min(...headings.map(Math.abs))).toBeGreaterThan(Math.PI * 0.85);
        expect(headings[1]).not.toBeCloseTo(-Math.PI * 0.9);
    });

    test("they raise the weapon and face the target, shoot, and lower it again", () => {
        const motion = start();
        const target = () => ({ aimAt: Math.PI / 2 });
        expect(names(play(motion, 30, target))).toEqual(["aim", "fire"]);
        expect(motion.heading).toBeCloseTo(Math.PI / 2);
        const shotAt = motion.now;
        const shot = play(motion, 20, () => ({ aimAt: Math.PI / 2, shotAt }));
        expect([shot[0].frame, shot.at(-1).frame]).toEqual([0, 2]);
        expect(names(play(motion, 90))).toEqual(["fire", "aim", "idle"]);
        expect(motion.heading).toBeCloseTo(Math.PI / 2);
    });

    test("a sheet without aiming pictures still works", () => {
        const motion = start();
        play(motion, 3, () => ({ aimAt: 0 }));
        expect(motionPicture(motion, (name) => ({ idle: 2, move: 4, fire: 2 })[name] ?? 0)).toEqual({ animation: "fire", frame: 1 });
    });
});

describe("the figure behind the sheets", () => {
    const joint = () => {
        const triple = () => ({ x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, { x, y, z }); } });
        return { position: triple(), rotation: triple() };
    };
    const arm = () => ({ shoulder: joint(), elbow: joint() });
    const leg = () => ({ hip: joint(), knee: joint() });
    const rig = { hips: joint(), torso: joint(), headGroup: joint(), leftArm: arm(), rightArm: arm(), leftLeg: leg(), rightLeg: leg() };
    const foot = ({ hip, knee }) => ({
        forward: 0.64 * Math.sin(hip.rotation.x) + 0.64 * Math.sin(hip.rotation.x + knee.rotation.x),
        height: rig.hips.position.y - 0.10 - 0.64 * Math.cos(hip.rotation.x) - 0.64 * Math.cos(hip.rotation.x + knee.rotation.x)
    });

    test("covers the ground that the game counts per cycle", () => {
        expect(Math.abs(STRIDE * UNIT_SPECS.rifle.pixelsPerMeter - STRIDE_PX)).toBeLessThan(0.5);
    });

    test("a foot on the ground moves back as fast as the body moves on", () => {
        const at = (share) => { applyWalkPose(rig, 0.25 + share, 1); return foot(rig.leftLeg); };
        for (const share of [0.02, 0.1, 0.18]) {
            const [now, next] = [at(share), at(share + 0.05)];
            expect(now.height).toBeCloseTo(0, 1);
            expect(now.forward - next.forward).toBeCloseTo(0.05 * STRIDE, 1);
        }
    });

    test("the cycle closes: the pose after the last one is the first one", () => {
        const pose = (step) => { applyWalkPose(rig, step, 12); return JSON.stringify(rig, (_, v) => (typeof v === "number" ? +v.toFixed(6) : v)); };
        expect(pose(12)).toBe(pose(0));
        expect(pose(6)).not.toBe(pose(0));
    });
});

describe("InfantryLookSystem", () => {
    function setup() {
        const world = new World();
        const layer = new PIXI.Container();
        const looks = new InfantryLookSystem(world, { application: { addToLayer: (child) => layer.addChild(child) }, isOnFoot: (type) => type === "rifle" });
        world.addSystem(looks);
        const animations = Object.fromEntries(Object.entries(SHEET).map(([name, n]) => [name, { fps: 10, loop: true, frames: [Array.from({ length: n }, (_, i) => i)] }]));
        const spawn = (type) => {
            const entity = world.createEntity();
            const sprite = new AtlasSprite({ anchor: [0.5, 0.7], facings: 1, animations }, new Map(Array.from({ length: 12 }, (_, i) => [i, PIXI.Texture.EMPTY])), { animation: "move" });
            const picture = new SpriteComponent(sprite);
            picture.sprite = sprite;
            for (const component of [new TransformComponent(100, 50), picture, new HealthComponent(10), new UnitComponent(type, "factionA", 0)]) entity.addComponent(component);
            return world.refreshEntity(entity);
        };
        const step = (steps = 1) => {
            for (let i = 0; i < steps; i++) {
                world.update(1 / 15);
                world.render(1);
            }
        };
        return { world, looks, layer, spawn, step };
    }

    test("people stand still where vehicles are left alone", () => {
        const { spawn, step } = setup();
        const [soldier, tank] = ["rifle", "main-tank"].map(spawn);
        step(3);
        expect(soldier.getComponent(SpriteComponent).sprite.animation).toBe("idle");
        expect(tank.getComponent(SpriteComponent).sprite.animation).toBe("move");
    });

    test("the dead fall, lie a while and are gone; whoever just leaves the map does not fall", () => {
        const { world, looks, layer, spawn, step } = setup();
        const [dead, gone] = [spawn("rifle"), spawn("rifle")];
        step(2);
        dead.getComponent(HealthComponent).takeDamage(99);
        dead.active = gone.active = false;
        step();
        expect(looks.fallen).toHaveLength(1);
        const [{ sprite }] = looks.fallen;
        expect([sprite.x, sprite.y, sprite.animation, sprite.currentFrame]).toEqual([100, 50, "death", 0]);
        step(15);
        expect(sprite.currentFrame).toBe(SHEET.death - 1);
        world.shiftPosition({ x: 10, y: 0, point: (p) => p, path: (p) => p });
        expect(sprite.x).toBe(110);
        step(15 * 12);
        expect([looks.fallen.length, layer.children.length]).toEqual([0, 0]);
    });

    test("prone infantry switches to prone animation and shifts gently while stationary (C30); sheets without prone fall back to idle", () => {
        const withProne = { ...SHEET, prone: 2 };
        const motion = start({ prone: false });
        advanceMotion(motion, { x: 0, y: 0, course: 0, now: 1000, prone: true });
        expect(motionPicture(motion, (name) => withProne[name] ?? 0).animation).toBe("prone");
        const frames = new Set();
        for (let t = 0; t < 1200; t += 150) {
            advanceMotion(motion, { x: 0, y: 0, course: 0, now: 1000 + t, prone: true });
            frames.add(motionPicture(motion, (name) => withProne[name] ?? 0).frame);
        }
        expect(frames.size).toBe(2);
        expect(motionPicture(motion, count).animation).toBe("idle");

        // InfantryLookSystem passes unit.isProne into AtlasSprite
        const world = new World();
        const layer = new PIXI.Container();
        world.addSystem(new InfantryLookSystem(world, { application: { addToLayer: (child) => layer.addChild(child) }, isOnFoot: (type) => type === "rifle" }));
        const animations = Object.fromEntries(Object.entries(withProne).map(([name, n]) => [name, { fps: 6, loop: true, frames: [Array.from({ length: n }, (_, i) => i)] }]));
        const entity = world.createEntity();
        const sprite = new AtlasSprite({ anchor: [0.5, 0.7], facings: 1, animations }, new Map(Array.from({ length: 12 }, (_, i) => [i, PIXI.Texture.EMPTY])), { animation: "idle" });
        const pic = new SpriteComponent(sprite);
        pic.sprite = sprite;
        const unit = new UnitComponent("rifle", "factionA", 0);
        unit.isProne = true;
        entity.addComponent(new TransformComponent(100, 50));
        entity.addComponent(pic);
        entity.addComponent(new HealthComponent(10));
        entity.addComponent(unit);
        world.refreshEntity(entity);
        world.update(1 / 15);
        world.render(1);
        expect(sprite.animation).toBe("prone");
        unit.isProne = false;
        world.update(1 / 15);
        world.render(1);
        expect(sprite.animation).toBe("idle");
    });
});
