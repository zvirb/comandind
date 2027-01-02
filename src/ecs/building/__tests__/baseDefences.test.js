/**
 * @jest-environment node
 *
 * Gate tests for B07: Base defences.
 * - Weapon-data targeting: ground-only, air-only, and dual-purpose defences.
 * - Unpowered 1950s defences (UNCC Pillbox, Twin Gun Battery, 40 mm Flak Pit;
 *   NALF Dug-in Gun, Quad Gun Pit; GEC Autocannon Pillbox) keep working without
 *   any base power or during low-power overload.
 * - GEC Oerlikon Radar Flak Post and Heavy Hypergolic Casemate are stronger and
 *   go offline when unpowered, out of range, or in low power.
 * - NALF Dug-in Gun stays hidden from enemy sight until it fires (U14).
 */
import fs from "node:fs";
import path from "node:path";
import * as PIXI from "pixi.js";
import { World } from "../../World.js";
import { Entity } from "../../Entity.js";
import { CombatSystem, MovementSystem, UnitMovementSystem } from "../../System.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { EntityFactory } from "../../EntityFactory.js";
import { StealthSystem, STEALTH_KINDS, getStealthKind } from "../../StealthSystem.js";
import { PowerSystem } from "../../economy/PowerSystem.js";
import { ProjectileSystem } from "../../combat/ProjectileSystem.js";
import { canReach } from "../../combat/targeting.js";
import {
    BuildingComponent,
    CombatComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../../Component.js";
import {
    UNPOWERED_BASE_DEFENCE_IDS,
    doesDefenceRequireBasePower,
    effectiveBuildingPowerRequired,
    isHiddenAmbushDefence
} from "../baseDefences.js";
import { validateGameData, formatDataError } from "../../../data/dataValidation.js";
import { DATA_FILES } from "../../../data/gameData.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { TileMap } from "../../../map/TileMap.js";
import { describeDefencePowerNote } from "../../../ui/BuildTooltip.js";

const TILE = 48;
const DATA_DIR = path.resolve(__dirname, "../../../../public/assets/data");
const readData = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"));
const readDataAsync = async (url) => ({
    ok: true,
    json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8"))
});

const at = (tx, ty = 20) => ({ x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE });

async function createMatch({ factions = ["factionA", "factionB", "factionC"] } = {}) {
    Entity.nextId = 1;
    const data = await new GameDataLoader({ fetchFn: readDataAsync }).loadGameData();
    data.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    const tileMap = new TileMap({ width: 48, height: 48, tileSize: TILE });
    const world = new World({ seed: 195407 });
    const power = new PowerSystem(world, { buildingDefs: data.buildings, tileSize: TILE, factions });
    const projectiles = new ProjectileSystem(world, { tileMap, tileSize: TILE, combatRules: data.rules.combat });
    const combat = new CombatSystem(world, projectiles, { tileMap, combatRules: data.rules.combat });
    const stealth = new StealthSystem(world, {
        tileSize: TILE,
        unitDefs: data.units,
        buildingDefs: data.buildings,
        projectileSystem: projectiles
    });
    world.addSystem(new MovementSystem(world));
    world.addSystem(new PathfindingSystem(world, tileMap));
    world.addSystem(new UnitMovementSystem(world));
    world.addSystem(power);
    world.addSystem(stealth);
    world.addSystem(combat);
    world.addSystem(projectiles);
    const factory = new EntityFactory(world, data, null, { headless: true });
    return { world, data, tileMap, power, stealth, combat, projectiles, factory };
}

function makeAirTarget(world, { x, y, faction = "factionB" }) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y, 0));
    e.addComponent(new HealthComponent(160, "aircraft"));
    const m = new MovementComponent();
    m.movementClass = "air";
    m.speed = 30;
    e.addComponent(m);
    const u = new UnitComponent("fighter", faction, 600);
    u.unitClass = "air";
    e.addComponent(u);
    world.refreshEntity(e);
    return e;
}

function makeHypergolicCasemate(world, data, { x, y, faction = "factionC", powerRequired = 35 }) {
    const w = data.weapons.get("hypergolic-casemate-gun");
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y, 0));
    e.addComponent(new HealthComponent(650, "concrete"));
    const b = new BuildingComponent("hypergolic-casemate", faction, 1400, 2 * TILE, 2 * TILE);
    b.powered = true;
    b.constructing = false;
    b.powerRequired = powerRequired;
    e.addComponent(b);
    const c = new CombatComponent(w.damage, w.range * TILE, 1 / w.reload, w, 0);
    c.canAttackGround = true;
    c.canAttackAir = false;
    c.hasTurret = true;
    c.turretTraverseRate = 200;
    e.addComponent(c);
    world.refreshEntity(e);
    return e;
}

describe("B07: Base defences targeting, power requirements, and Dug-in Gun stealth", () => {
    test("game data validates cleanly and GEC radar-predicted weapons outclass unpowered equivalents", () => {
        const raw = Object.fromEntries(DATA_FILES.map((name) => [name, readData(name)]));
        expect(validateGameData(raw).map(formatDataError)).toEqual([]);

        const flak = raw.weapons.flak;
        const oerlikon = raw.weapons["oerlikon-radar-flak"];
        expect(oerlikon.damage).toBeGreaterThan(flak.damage);
        expect(oerlikon.range).toBeGreaterThan(flak.range);
        expect(oerlikon.damage / oerlikon.reload).toBeGreaterThan(flak.damage / flak.reload);
        expect(raw.buildings["oerlikon-flak-post"].weapon).toBe("oerlikon-radar-flak");
        expect(raw.buildings["oerlikon-flak-post"].powerRequired).toBeGreaterThan(0);

        const heavy = raw.weapons["heavy-cannon"];
        const hypergolic = raw.weapons["hypergolic-casemate-gun"];
        expect(hypergolic.damage).toBeGreaterThan(heavy.damage);
        expect(hypergolic.range).toBeGreaterThan(heavy.range);
        expect(hypergolic.damage / hypergolic.reload).toBeGreaterThan(heavy.damage / heavy.reload);

        for (const id of UNPOWERED_BASE_DEFENCE_IDS) {
            expect(raw.buildings[id].powerRequired).toBe(0);
            expect(doesDefenceRequireBasePower(raw.buildings[id], id)).toBe(false);
            expect(effectiveBuildingPowerRequired(raw.buildings[id], id)).toBe(0);
            expect(describeDefencePowerNote({ ...raw.buildings[id], id })).toMatch(/without base power/i);
        }
        expect(doesDefenceRequireBasePower(raw.buildings["oerlikon-flak-post"], "oerlikon-flak-post")).toBe(true);
        expect(describeDefencePowerNote({ ...raw.buildings["oerlikon-flak-post"], id: "oerlikon-flak-post" })).toMatch(/requires 20 MW/i);
        expect(doesDefenceRequireBasePower({ weapon: "hypergolic-casemate-gun", powerRequired: 35 }, "hypergolic-casemate")).toBe(true);
        expect(isHiddenAmbushDefence(raw.buildings["dug-in-gun"], "dug-in-gun")).toBe(true);
    });

    test("defences target strictly according to weapon data (ground, air, and dual-purpose)", async () => {
        const { world, data, factory } = await createMatch();
        const ground = factory.createPlayerUnit("main-tank", at(14, 20).x, at(14, 20).y, "factionC");
        const air = makeAirTarget(world, { x: at(14, 22).x, y: at(14, 22).y, faction: "factionC" });

        for (const [id, faction] of [
            ["pillbox", "factionA"],
            ["twin-gun-battery", "factionA"],
            ["dug-in-gun", "factionB"],
            ["autocannon-pillbox", "factionC"]
        ]) {
            const b = factory.createBuilding(id, at(10, 20).x, at(10, 20).y, faction);
            const c = b.getComponent(CombatComponent);
            expect(canReach(c, ground)).toBe(true);
            expect(canReach(c, air)).toBe(false);
        }

        const casemate = makeHypergolicCasemate(world, data, { x: at(10, 24).x, y: at(10, 24).y, faction: "factionC" });
        expect(canReach(casemate.getComponent(CombatComponent), ground)).toBe(true);
        expect(canReach(casemate.getComponent(CombatComponent), air)).toBe(false);

        for (const [id, faction] of [
            ["flak-pit", "factionA"],
            ["oerlikon-flak-post", "factionC"]
        ]) {
            const b = factory.createBuilding(id, at(10, 28).x, at(10, 28).y, faction);
            const c = b.getComponent(CombatComponent);
            expect(canReach(c, air)).toBe(true);
            expect(canReach(c, ground)).toBe(false);
        }

        const quad = factory.createBuilding("quad-gun-pit", at(10, 32).x, at(10, 32).y, "factionB");
        const quadC = quad.getComponent(CombatComponent);
        expect(canReach(quadC, ground)).toBe(true);
        expect(canReach(quadC, air)).toBe(true);
        world.destroy();
    });

    test("all six unpowered defences stay online with zero power plants while GEC radar-predicted defences go offline", async () => {
        const { world, data, power, factory } = await createMatch();

        // Zero power plants on map!
        const unpowered = [
            factory.createBuilding("pillbox", at(8, 10).x, at(8, 10).y, "factionA"),
            factory.createBuilding("twin-gun-battery", at(12, 10).x, at(12, 10).y, "factionA"),
            factory.createBuilding("flak-pit", at(38, 10).x, at(38, 10).y, "factionA"), // out of reach of the aircraft below
            factory.createBuilding("dug-in-gun", at(8, 14).x, at(8, 14).y, "factionB"),
            factory.createBuilding("quad-gun-pit", at(12, 14).x, at(12, 14).y, "factionB"),
            factory.createBuilding("autocannon-pillbox", at(8, 18).x, at(8, 18).y, "factionC")
        ];
        const oerlikon = factory.createBuilding("oerlikon-flak-post", at(14, 18).x, at(14, 18).y, "factionC");
        const casemate = makeHypergolicCasemate(world, data, { x: at(18, 18).x, y: at(18, 18).y, faction: "factionC", powerRequired: 35 });

        power.refresh();
        for (const def of unpowered) {
            expect(def.getComponent(BuildingComponent).powered).toBe(true);
        }
        expect(oerlikon.getComponent(BuildingComponent).powered).toBe(false);
        expect(casemate.getComponent(BuildingComponent).powered).toBe(false);

        // Enemy air & ground targets inside range: unpowered pillbox still shoots, unpowered oerlikon cannot.
        const pillboxTarget = factory.createPlayerUnit("rifle", at(10, 10).x, at(10, 10).y, "factionB");
        const oerlikonTarget = makeAirTarget(world, { x: at(16, 18).x, y: at(16, 18).y, faction: "factionB" });
        const casemateTarget = factory.createPlayerUnit("main-tank", at(22, 18).x, at(22, 18).y, "factionB");
        unpowered[0].getComponent(CombatComponent).lastAttackTime = -10000;
        oerlikon.getComponent(CombatComponent).lastAttackTime = -10000;
        casemate.getComponent(CombatComponent).lastAttackTime = -10000;

        for (let i = 0; i < 30; i++) world.update(0.05);
        expect(pillboxTarget.getComponent(HealthComponent).currentHealth).toBeLessThan(
            pillboxTarget.getComponent(HealthComponent).maxHealth
        );
        expect(oerlikonTarget.getComponent(HealthComponent).currentHealth).toBe(160);
        expect(casemateTarget.getComponent(HealthComponent).currentHealth).toBe(
            casemateTarget.getComponent(HealthComponent).maxHealth
        );

        // Adding a GEC power plant brings Oerlikon Radar Flak Post and Heavy Hypergolic Casemate online!
        const plant = factory.createBuilding("boiler-turbine-house", at(16, 20).x, at(16, 20).y, "factionC");
        power.refresh();
        expect(oerlikon.getComponent(BuildingComponent).powered).toBe(true);
        expect(casemate.getComponent(BuildingComponent).powered).toBe(true);

        for (let i = 0; i < 40; i++) world.update(0.05);
        expect(oerlikonTarget.getComponent(HealthComponent).currentHealth).toBeLessThan(160);
        expect(casemateTarget.getComponent(HealthComponent).currentHealth).toBeLessThan(
            casemateTarget.getComponent(HealthComponent).maxHealth
        );

        // Destroying the power plant immediately shuts down both radar-predicted defences.
        plant.getComponent(HealthComponent).takeDamage(9999);
        plant.active = false;
        world.update(0.05);
        power.refresh();
        expect(oerlikon.getComponent(BuildingComponent).powered).toBe(false);
        expect(casemate.getComponent(BuildingComponent).powered).toBe(false);
        world.destroy();
    });

    test("NALF Dug-in Gun stays hidden from enemy sight until it fires and re-conceals afterwards (U14)", async () => {
        const { world, factory, data } = await createMatch();
        const dugIn = factory.createBuilding("dug-in-gun", at(10, 20).x, at(10, 20).y, "factionB");
        expect(getStealthKind(dugIn, data.units, data.buildings)).toBe(STEALTH_KINDS.INFILTRATOR);

        // Approaching UNCC tank outside dug-in-gun range cannot see or auto-target it.
        const enemy = factory.createPlayerUnit("main-tank", at(17, 20).x, at(17, 20).y, "factionA");
        expect(world.canSeeEntity("factionA", dugIn)).toBe(false);
        world.update(0.1);
        expect(enemy.getComponent(CombatComponent).target).toBeNull();

        // Enemy enters dug-in-gun range (6 tiles) -> dug-in-gun fires and reveals itself!
        enemy.getComponent(TransformComponent).x = at(14, 20).x;
        dugIn.getComponent(CombatComponent).lastAttackTime = -10000;
        for (let i = 0; i < 15 && !world.canSeeEntity("factionA", dugIn); i++) {
            world.update(0.05);
        }
        expect(world.canSeeEntity("factionA", dugIn)).toBe(true);

        // Move enemy back out and wait past infiltratorRevealMs -> conceals again.
        enemy.getComponent(TransformComponent).x = at(22, 20).x;
        for (let i = 0; i < 100; i++) world.update(0.05);
        expect(world.canSeeEntity("factionA", dugIn)).toBe(false);
        world.destroy();
    });
});
