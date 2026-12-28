import * as PIXI from "pixi.js";
import { World } from "../World.js";
import { EntityFactory } from "../EntityFactory.js";
import { SpriteComponent, UnitComponent, BuildingComponent, CombatComponent, AIComponent, MovementComponent, SelectableComponent } from "../Component.js";
import { System } from "../System.js";

function stubGameData() {
    const units = { "main-tank": { id: "main-tank", class: "vehicle", cost: 900, health: 450, speed: 18, damage: 30, range: 5 } };
    const buildings = {
        hq: { id: "hq", width: 3, height: 3, cost: 2500, health: 1000 },
        power: { id: "power", width: 2, height: 2, cost: 300, health: 400 },
        barracks: { id: "barracks", width: 2, height: 2, cost: 300, health: 500 }
    };
    const requests = [];
    return {
        requests,
        getUnitInfo: (id) => units[id] || null,
        getBuildingInfo: (id) => buildings[id] || null,
        getTileSize: () => 24,
        getFactionColor: (faction) => (faction === "factionA" ? 0x3b82f6 : 0xef4444),
        getPlaceholderTexture: (kind, id, faction) => {
            requests.push([kind, id, faction]);
            return PIXI.Texture.EMPTY;
        }
    };
}

describe("EntityFactory speeds", () => {
    test("each unit travels at the speed in the data, times the scale in the rules", () => {
        const data = stubGameData();
        const speedOf = (speed) => {
            data.getUnitInfo = () => ({ id: "x", class: "vehicle", speed });
            return new EntityFactory(new World(), data).createUnit("x").getComponent(MovementComponent).speed;
        };
        data.rules = { unitSpeedScale: 2 };
        expect([speedOf(40), speedOf(14)]).toEqual([80, 28]);
        delete data.rules;
        expect(speedOf(40)).toBeGreaterThan(speedOf(14));
        expect(speedOf(undefined)).toBe(50);
    });
});

describe("EntityFactory airships", () => {
    test("only the side whose bomber is an airship gets the large one", () => {
        const data = stubGameData();
        data.getUnitInfo = () => ({ id: "bomber", class: "air", speed: 30, airship: { factions: ["factionC"], length: 5, width: 2 } });
        const make = (faction) => new EntityFactory(new World(), data).createUnit("bomber", 0, 0, faction);
        const airship = make("factionC");
        expect(airship.getComponent(UnitComponent).isAirship).toBe(true);
        expect(airship.getComponent(SelectableComponent)).toMatchObject({ length: 240, width: 96 });
        expect(make("factionA").getComponent(UnitComponent).isAirship).toBeFalsy();
    });
});

describe("EntityFactory weapons", () => {
    test("weapon ranges go from tiles in the data to pixels in the match", () => {
        const data = stubGameData();
        const weaponInfo = { targets: ["ground"], minRange: 3 };
        data.getBuildingInfo = () => ({ id: "turret", damage: 20, range: 6, weaponInfo });
        const factory = new EntityFactory(new World(), data);
        expect(factory.createUnit("main-tank").getComponent(CombatComponent)).toMatchObject({ range: 120, minRange: 0 });
        const turret = factory.createBuilding("turret");
        expect(turret.getComponent(CombatComponent)).toMatchObject({ range: 144, minRange: 72 });
        expect(turret.getComponent(AIComponent).alertRadius).toBe(144);
    });
});

describe("EntityFactory art sets", () => {
    const drawn = (...ids) => {
        const asked = [];
        const atlas = { getSpriteConfig: (id) => (ids.includes(id) ? {} : null), createAnimatedSprite: (id) => { asked.push(id); return new PIXI.Sprite(PIXI.Texture.EMPTY); } };
        new EntityFactory(new World(), stubGameData(), atlas).createDisplayObject("unit", "main-tank", "factionA");
        return asked;
    };

    test("a match draws the 1950s unit, and the 2050 drawing until there is one", () => {
        expect(drawn("a-main-tank", "a-1950-line-tank")).toEqual(["a-1950-line-tank"]);
        expect(drawn("a-main-tank")).toEqual(["a-main-tank"]);
        expect(drawn()).toEqual([]);
    });
});

describe("EntityFactory placeholders", () => {
    test("units get a faction-coloured placeholder sprite and role-id component", () => {
        const data = stubGameData();
        const factory = new EntityFactory(new World(), data, null);
        const entity = factory.createUnit("main-tank", 10, 20, "factionB");
        expect(entity).not.toBeNull();
        expect(entity.getComponent(SpriteComponent).texture).toBeInstanceOf(PIXI.Sprite);
        expect(entity.getComponent(UnitComponent).unitType).toBe("main-tank");
        expect(entity.getComponent(UnitComponent).faction).toBe("factionB");
        expect(entity.hasComponent(CombatComponent)).toBe(true);
        expect(data.requests).toEqual([["unit", "main-tank", "factionB"]]);
    });

    test("unknown ids return null", () => {
        const factory = new EntityFactory(new World(), stubGameData(), null);
        jest.spyOn(console, "warn").mockImplementation(() => {});
        expect(factory.createUnit("nope")).toBeNull();
        expect(factory.createBuilding("nope")).toBeNull();
        console.warn.mockRestore();
    });

    test("createBase places hq, power and barracks for the faction", () => {
        const factory = new EntityFactory(new World(), stubGameData(), null);
        const base = factory.createBase(0, 0, "factionA");
        expect(base.map(e => e.getComponent(BuildingComponent).buildingType)).toEqual(["hq", "power", "barracks"]);
    });

    test("uses atlas art when the sprite id is registered", () => {
        const animated = new PIXI.Sprite(PIXI.Texture.EMPTY);
        const atlas = {
            getSpriteConfig: (id) => (id === "a-main-tank" ? {} : null),
            createAnimatedSprite: jest.fn(() => animated)
        };
        const data = stubGameData();
        const factory = new EntityFactory(new World(), data, atlas);
        const entity = factory.createUnit("main-tank", 0, 0, "factionA");
        expect(atlas.createAnimatedSprite).toHaveBeenCalledWith("a-main-tank", "idle", { teamColor: 0x3b82f6 });
        expect(entity.getComponent(SpriteComponent).texture).toBe(animated);
        expect(data.requests).toHaveLength(0);
    });
});

describe("World.refreshEntity", () => {

    class SpriteWatcher extends System {
        constructor(world) { super(world); this.requiredComponents = [SpriteComponent]; }
    }
    class AIWatcher extends System {
        constructor(world) { super(world); this.requiredComponents = [AIComponent]; }
    }

    test("factory entities reach systems that need their components", () => {
        const world = new World();
        const sprites = world.addSystem(new SpriteWatcher(world));
        const ai = world.addSystem(new AIWatcher(world));
        const factory = new EntityFactory(world, stubGameData(), null);
        const unit = factory.createUnit("main-tank", 0, 0, "factionA");
        expect(sprites.entities.has(unit)).toBe(true);
        expect(ai.entities.has(unit)).toBe(true);
    });
});
