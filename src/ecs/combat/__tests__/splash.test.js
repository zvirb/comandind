import fs from "fs";
import * as PIXI from "pixi.js";
import { World } from "../../World.js";
import { EntityFactory } from "../../EntityFactory.js";
import { HealthComponent, TransformComponent } from "../../Component.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { NEUTRAL_FACTION } from "../../../data/gameData.js";
import { ProjectileSystem } from "../ProjectileSystem.js";
import { damageAgainst } from "../damage.js";
import { splashShare } from "../splash.js";

const TILE = 48;
const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });

let data, world, factory, impacts;

beforeEach(async () => {
    data = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    data.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    world = new World();
    factory = new EntityFactory(world, data);
    impacts = [];
});

afterEach(() => world.destroy());

const at = (tiles) => 1000 + tiles * TILE;
const unit = (id, x, side = "factionB", y = 0) => factory.createPlayerUnit(id, at(x), at(y), side);
const lost = (entity) => {
    const { maxHealth, currentHealth } = entity.getComponent(HealthComponent);
    return maxHealth - currentHealth;
};
const armourOf = (entity) => entity.getComponent(HealthComponent).armorType;

function projectiles(friendlyFire = data.rules.friendlyFire) {
    const system = new ProjectileSystem(world, { tileSize: TILE, friendlyFire, onImpact: (impact) => impacts.push(impact) });
    world.addSystem(system);
    return system;
}

/** Fire one shot and run until it has landed. */
function shoot(system, shooter, target) {
    system.fire(shooter, target);
    for (let i = 0; i < 60 && system.getActiveProjectiles().length > 0; i++) world.update(1 / 15);
}

describe("splashShare", () => {
    const splash = { radius: 100, edgeDamage: 0.25 };

    test("falls in a straight line from the centre to the edge, and is nothing beyond", () => {
        expect(splashShare(splash, 0)).toBe(1);
        expect(splashShare(splash, 50)).toBeCloseTo(0.625);
        expect(splashShare(splash, 100)).toBeCloseTo(0.25);
        expect(splashShare(splash, 100.01)).toBe(0);
    });
});

describe("area damage", () => {
    test("hurts everything in reach, less the further it is", () => {
        const system = projectiles();
        const shooter = unit("artillery", 0, "factionA");
        const target = unit("main-tank", 6);
        const near = unit("main-tank", 6.5);
        const far = unit("main-tank", 7.5); // exactly at the edge of the 1.5 tiles
        const outside = unit("main-tank", 7.6);
        const artillery = data.weapons.get("artillery-shell");
        shoot(system, shooter, target);

        const hit = (share) => damageAgainst(artillery, armourOf(target), share);
        expect([target, near, far, outside].map(lost)).toEqual([hit(1), hit(0.75), hit(0.25), 0]);
        expect(hit(1)).toBeGreaterThan(hit(0.75));
        expect(impacts).toHaveLength(1);
        expect(impacts[0]).toMatchObject({ damage: hit(1), killed: false });
        expect(impacts[0].hits.map((h) => h.target)).toEqual([target, near, far]);
    });

    test("a shell whose target drove away still hurts who stands there", () => {
        const system = projectiles();
        const shooter = unit("artillery", 0, "factionA");
        const target = unit("main-tank", 6);
        const bystander = unit("main-tank", 6.5);
        system.fire(shooter, target);
        target.getComponent(TransformComponent).x += 5 * TILE;
        for (let i = 0; i < 60; i++) world.update(1 / 15);
        expect(lost(target)).toBe(0);
        expect(lost(bystander)).toBeGreaterThan(0);
        expect(impacts[0]).toMatchObject({ target: null, damage: 0 });
    });

    test("hurts the shooter's own side and neutral units, but not the shooter", () => {
        expect(data.rules.friendlyFire).toBe(true);
        const system = projectiles();
        const shooter = unit("artillery", 0, "factionA");
        const target = unit("main-tank", 0.5);
        const friend = unit("main-tank", 0.5, "factionA", 0.5);
        const neutral = unit("main-tank", 0.5, NEUTRAL_FACTION, -0.5);
        shoot(system, shooter, target);
        expect(lost(target)).toBeGreaterThan(0);
        expect(lost(friend)).toBeGreaterThan(0);
        expect(lost(neutral)).toBe(lost(friend));
        expect(lost(shooter)).toBe(0);
    });

    test("with friendly fire off only the shooter's own side is spared", () => {
        const system = projectiles(false);
        const target = unit("main-tank", 6);
        const friend = unit("main-tank", 6.5, "factionA");
        const neutral = unit("main-tank", 6.5, NEUTRAL_FACTION);
        shoot(system, unit("artillery", 0, "factionA"), target);
        expect(lost(friend)).toBe(0);
        expect(lost(target)).toBeGreaterThan(0);
        expect(lost(neutral)).toBeGreaterThan(0);
    });

    test("leaves aircraft and crystals alone, but not animals", () => {
        const system = projectiles();
        const target = unit("main-tank", 6);
        const plane = unit("air", 6);
        const crystal = factory.createResource(at(6), at(0));
        const herd = factory.createAnimal("deer", at(6), at(0));
        shoot(system, unit("artillery", 0, "factionA"), target);
        expect([plane, crystal].map(lost)).toEqual([0, 0]);
        expect(impacts[0].hits.map((hit) => hit.target)).toEqual([target, herd]);
    });

    test("hits a building once, from its nearest edge", () => {
        const system = projectiles();
        const target = unit("main-tank", 6);
        const power = factory.createBuilding("power", at(8), at(0), "factionB");
        shoot(system, unit("artillery", 0, "factionA"), target);
        const hits = impacts[0].hits.filter((h) => h.target === power);
        expect(hits).toHaveLength(1);
        // Its centre is 2 tiles away, outside the 1.5 of the shell
        expect(hits[0].damage).toBeGreaterThan(0);
    });

    test("kills are removed and reported, and a second shell in the same step skips them", () => {
        const system = projectiles();
        const shooter = unit("artillery", 0, "factionA");
        const target = unit("main-tank", 6);
        const weak = unit("rifle", 6.5);
        weak.getComponent(HealthComponent).currentHealth = 1;
        system.fire(shooter, target);
        shoot(system, shooter, target);
        expect(impacts).toHaveLength(2);
        expect(impacts[0].hits.find((h) => h.target === weak)).toMatchObject({ killed: true });
        expect(impacts[1].hits.map((h) => h.target)).toEqual([target]);
        expect([...world.entities]).not.toContain(weak);
    });

    test("a weapon without area damage hits only its target", () => {
        const system = projectiles();
        const target = unit("main-tank", 4);
        const near = unit("main-tank", 4);
        shoot(system, unit("main-tank", 0, "factionA"), target);
        expect(lost(target)).toBeGreaterThan(0);
        expect(lost(near)).toBe(0);
        expect(impacts[0].hits.map((h) => h.target)).toEqual([target]);
    });
});
