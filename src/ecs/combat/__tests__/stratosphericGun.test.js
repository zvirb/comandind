/**
 * @jest-environment node
 *
 * Gate tests for AB12: UNCC Stratospheric Railway Gun.
 * - Tier-4 building (not a superweapon), needs 60 MW base power and halts when unpowered.
 * - Targets enemy buildings and ignores lone mobile units.
 * - Half-map range (64 tiles on 128x128, 128 tiles on 256x256, out-of-range refused).
 * - Wide 10-tile dead zone (< 10 tiles refused for auto-fire & bombardSpot, >= 10 engaged).
 * - Mandatory friendly sight / spotter for auto-fire, ATTACK, and bombardSpot;
 *   losing the spotter blinds it immediately.
 * - Slow track traverse (15 deg/s) and long 20 s reload between shells.
 * - Falling shell whistle (~1.35 s before impact) & MatchSounds.shellWhistled plays "weapon-bomb".
 * - Save/Load and deterministic replay parity.
 */
import fs from "node:fs";
import path from "node:path";
import * as PIXI from "pixi.js";
import { World } from "../../World.js";
import { Entity } from "../../Entity.js";
import { CombatSystem, MovementSystem, UnitMovementSystem } from "../../System.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { EntityFactory } from "../../EntityFactory.js";
import { ProjectileSystem } from "../ProjectileSystem.js";
import {
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    TransformComponent,
    UnitComponent
} from "../../Component.js";
import {
    STRATOSPHERIC_GUN_DEFAULTS,
    effectiveStratosphericMaxRangeTiles,
    getStratosphericGunSpec,
    isStratosphericSiegeGun
} from "../stratosphericGun.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { TileMap } from "../../../map/TileMap.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { createMatchState } from "../../../game/matchState.js";
import { MatchSounds } from "../../../audio/MatchSounds.js";

const TILE = 48;
const readDataAsync = async (url) => ({
    ok: true,
    json: async () => JSON.parse(fs.readFileSync(path.join(process.cwd(), `public${url}`), "utf8"))
});
const at = (tx, ty = 20) => ({ x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE });

async function createMatch({ width = 128, height = 128, seed = 195612 } = {}) {
    Entity.nextId = 1;
    const data = await new GameDataLoader({ fetchFn: readDataAsync }).loadGameData();
    data.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    const tileMap = new TileMap({ width, height, tileSize: TILE });
    const world = new World({ seed });
    const match = createMatchState({ startingCredits: 5000 });
    const whistles = [];
    const impacts = [];
    const projectiles = new ProjectileSystem(world, {
        tileMap,
        tileSize: TILE,
        combatRules: data.rules.combat,
        onWhistle: (w) => whistles.push(w),
        onImpact: (imp) => impacts.push(imp)
    });
    const combat = new CombatSystem(world, projectiles, {
        tileMap,
        combatRules: data.rules.combat
    });
    world.addSystem(new MovementSystem(world));
    world.addSystem(new PathfindingSystem(world, tileMap));
    world.addSystem(new UnitMovementSystem(world));
    world.addSystem(combat);
    world.addSystem(projectiles);
    const factory = new EntityFactory(world, data, null, { headless: true });

    const stepSeconds = (seconds, dt = 1 / 15) => {
        const ticks = Math.round(seconds / dt);
        for (let i = 0; i < ticks; i++) world.stepFixedTick(dt);
    };

    return { world, data, tileMap, match, combat, projectiles, factory, whistles, impacts, stepSeconds };
}

function placeGun(m, tx = 10, ty = 20, faction = "factionA") {
    const pos = at(tx, ty);
    const gun = m.factory.createBuilding("railway-siege-gun", pos.x, pos.y, faction);
    const b = gun.getComponent(BuildingComponent);
    b.constructing = false;
    b.powered = true;
    const c = gun.getComponent(CombatComponent);
    c.turretRotation = 0;
    c.lastAttackTime = -100000;
    return gun;
}

function placeBuilding(m, type = "barracks", tx = 45, ty = 20, faction = "factionB") {
    const pos = at(tx, ty);
    const e = m.factory.createBuilding(type, pos.x, pos.y, faction);
    const b = e.getComponent(BuildingComponent);
    b.constructing = false;
    b.powered = true;
    return e;
}

function placeSpotter(m, tx = 41, ty = 20, faction = "factionA") {
    const pos = at(tx, ty);
    const e = m.factory.createUnit("scout", pos.x, pos.y, faction);
    e.getComponent(UnitComponent).sight = 9;
    e.removeComponent(CombatComponent);
    return m.world.refreshEntity(e);
}

describe("AB12: Stratospheric Railway Gun", () => {
    test("is a Tier-4 powered building with expected defaults (not a superweapon)", async () => {
        const m = await createMatch();
        const def = m.data.buildings.get("railway-siege-gun");
        expect(def.tier).toBe(4);
        expect(def.powerRequired).toBe(60);
        expect(def.capabilities ?? []).not.toContain("superweapon");

        const gun = placeGun(m);
        expect(isStratosphericSiegeGun(gun)).toBe(true);
        const spec = getStratosphericGunSpec(gun);
        expect(spec).toMatchObject({
            requiresSpotter: true,
            minRangeTiles: 10,
            maxRangeTiles: 64,
            reloadSeconds: STRATOSPHERIC_GUN_DEFAULTS.reloadSeconds,
            turretTraverseRate: STRATOSPHERIC_GUN_DEFAULTS.turretTraverseRate,
            whistleLeadSeconds: STRATOSPHERIC_GUN_DEFAULTS.whistleLeadSeconds,
            buildingsOnly: true
        });
        expect(effectiveStratosphericMaxRangeTiles(spec, new TileMap({ width: 128, height: 128, tileSize: TILE }))).toBe(64);
        expect(effectiveStratosphericMaxRangeTiles(spec, new TileMap({ width: 256, height: 256, tileSize: TILE }))).toBe(128);

        const combat = gun.getComponent(CombatComponent);
        expect(combat.weapon.id).toBe("stratospheric-shell");
        expect(combat.weapon.trajectory).toBe("ballistic");
        expect(combat.weapon.requiresSpotter).toBe(true);
        expect(combat.weapon.stratosphericWhistle).toBe(true);
        expect(combat.turretTraverseRate).toBe(15);

        // Unpowered gun cannot fire even at a spotted enemy building.
        gun.getComponent(BuildingComponent).powered = false;
        placeBuilding(m, "barracks", 40, 20, "factionB");
        placeSpotter(m, 35, 20, "factionA");
        m.stepSeconds(2);
        expect(m.projectiles.getActiveProjectiles()).toHaveLength(0);
        expect(m.impacts).toHaveLength(0);
    });

    test("refuses targets inside 10-tile dead zone and beyond half-map max range", async () => {
        const m = await createMatch({ width: 128, height: 128 });
        const gun = placeGun(m, 20, 20, "factionA");
        const close = placeBuilding(m, "barracks", 27, 20, "factionB"); // ~7 tiles center-to-center
        placeSpotter(m, 23, 20, "factionA");

        m.stepSeconds(2);
        expect(m.projectiles.getActiveProjectiles()).toHaveLength(0);

        // Explicit bombardSpot inside the dead zone is also refused.
        const closePos = close.getComponent(TransformComponent);
        gun.getComponent(BuildingComponent).bombardSpot = { x: closePos.x, y: closePos.y };
        m.stepSeconds(2);
        expect(m.projectiles.getActiveProjectiles()).toHaveLength(0);

        // Clear close building and place one beyond half-map (64 tiles) at 78 tiles away.
        close.active = false;
        gun.getComponent(BuildingComponent).bombardSpot = null;
        placeBuilding(m, "barracks", 98, 20, "factionB");
        placeSpotter(m, 93, 20, "factionA");
        m.stepSeconds(2);
        expect(m.projectiles.getActiveProjectiles()).toHaveLength(0);
    });

    test("scales to 128-tile half-map range on 256x256 maps", async () => {
        const m = await createMatch({ width: 256, height: 256 });
        const gun = placeGun(m, 20, 20, "factionA");
        placeBuilding(m, "barracks", 120, 20, "factionB"); // 100 tiles (< 128)
        placeSpotter(m, 115, 20, "factionA");

        m.stepSeconds(1);
        expect(gun.getComponent(CombatComponent).range).toBe(128 * TILE);
        expect(m.projectiles.getActiveProjectiles()).toHaveLength(1);
    });

    test("targets enemy buildings only and ignores lone mobile units", async () => {
        const m = await createMatch();
        const gun = placeGun(m, 10, 20, "factionA");
        const enemyUnit = m.factory.createUnit("rifle", at(35, 20).x, at(35, 20).y, "factionB");
        placeSpotter(m, 30, 20, "factionA");

        m.stepSeconds(2);
        expect(m.projectiles.getActiveProjectiles()).toHaveLength(0);

        // Explicit ATTACK order on a mobile unit is also cleared.
        gun.getComponent(CommandComponent).issueCommand("attack", { targetId: enemyUnit.id });
        m.stepSeconds(1);
        expect(m.projectiles.getActiveProjectiles()).toHaveLength(0);
        expect(gun.getComponent(CommandComponent).currentCommand).toBeNull();
    });

    test("mandatory spotter sight for auto-fire, ATTACK, and bombardSpot; blinds when spotter dies", async () => {
        const m = await createMatch();
        const gun = placeGun(m, 10, 20, "factionA");
        const target = placeBuilding(m, "barracks", 45, 20, "factionB"); // 35 tiles (> 6 sight)
        const targetPos = target.getComponent(TransformComponent);

        // Unseen target: auto-fire, ATTACK, and bombardSpot all refuse to fire.
        m.stepSeconds(2);
        expect(m.projectiles.getActiveProjectiles()).toHaveLength(0);
        gun.getComponent(CommandComponent).issueCommand("attack", { targetId: target.id });
        m.stepSeconds(2);
        expect(m.projectiles.getActiveProjectiles()).toHaveLength(0);
        gun.getComponent(CommandComponent).clearCommands();
        gun.getComponent(BuildingComponent).bombardSpot = { x: targetPos.x, y: targetPos.y };
        m.stepSeconds(2);
        expect(m.projectiles.getActiveProjectiles()).toHaveLength(0);

        // Friendly spotter reveals target -> fires immediately along east axis.
        const spotter = placeSpotter(m, 40, 20, "factionA");
        m.stepSeconds(1);
        expect(m.projectiles.getActiveProjectiles()).toHaveLength(1);

        // Kill spotter and advance past reload -> gun is blinded again.
        spotter.getComponent(HealthComponent).takeDamage(Infinity);
        spotter.active = false;
        const firedCount = m.impacts.length + m.projectiles.getActiveProjectiles().length;
        m.stepSeconds(25);
        expect(m.impacts.length + m.projectiles.getActiveProjectiles().length).toBe(firedCount);
    });

    test("slow track traverse delays off-bore fire and reload takes 20 seconds", async () => {
        const m = await createMatch();
        const gun = placeGun(m, 10, 20, "factionA");
        placeBuilding(m, "hq", 10, 50, "factionB"); // 90 deg south of rest heading 0; survives first shell
        placeSpotter(m, 10, 45, "factionA");

        // At 15 deg/s, turning ~90 deg into the firing arc (>74 deg) takes ~5 s.
        m.stepSeconds(2);
        expect(m.projectiles.getActiveProjectiles()).toHaveLength(0);
        expect(gun.getComponent(CombatComponent).turretRotation).toBeGreaterThan(0.3);

        m.stepSeconds(6);
        const totalAfterFirst = m.impacts.length + m.projectiles.getActiveProjectiles().length;
        expect(totalAfterFirst).toBe(1);

        // During the 20 s reload window, no second shell leaves the barrel.
        m.stepSeconds(12);
        expect(m.impacts.length + m.projectiles.getActiveProjectiles().length).toBe(1);

        m.stepSeconds(10);
        expect(m.impacts.length + m.projectiles.getActiveProjectiles().length).toBe(2);
    });

    test("emits shell whistle warning ~1.35 s before impact and plays weapon-bomb sound", async () => {
        const m = await createMatch();
        const worldWhistles = [];
        m.world.onShellWhistle = (ev) => worldWhistles.push(ev);
        placeGun(m, 10, 20, "factionA");
        placeBuilding(m, "barracks", 46, 20, "factionB"); // 36 tiles -> 4.0 s flight at 9 tiles/s
        placeSpotter(m, 41, 20, "factionA");

        let whistleTime = null;
        let impactTime = null;
        for (let i = 0; i < 120; i++) {
            m.world.stepFixedTick(1 / 15);
            if (whistleTime === null && m.whistles.length > 0) whistleTime = m.world.simTimeMs;
            if (impactTime === null && m.impacts.length > 0) impactTime = m.world.simTimeMs;
        }
        expect(whistleTime).not.toBeNull();
        expect(impactTime).not.toBeNull();
        expect(worldWhistles).toHaveLength(1);
        const leadSec = (impactTime - whistleTime) / 1000;
        expect(leadSec).toBeGreaterThanOrEqual(1.1);
        expect(leadSec).toBeLessThanOrEqual(1.6);

        const audio = { play: jest.fn(), setMood: jest.fn(), now: () => 0, view: () => ({ x: 0, y: 0, width: 1280, height: 720 }) };
        const sounds = new MatchSounds({ audio, world: m.world, faction: "factionA" });
        sounds.shellWhistled(m.whistles[0]);
        expect(audio.play).toHaveBeenCalledWith("weapon-bomb", {
            at: { x: m.whistles[0].x, y: m.whistles[0].y },
            carries: true
        });
    });

    test("Save/Load preserves railway gun state and replays deterministically", async () => {
        const runToSave = async () => {
            const m = await createMatch();
            const gun = placeGun(m, 10, 20, "factionA");
            placeBuilding(m, "barracks", 40, 20, "factionB");
            placeSpotter(m, 35, 20, "factionA");
            gun.getComponent(BuildingComponent).bombardSpot = at(40, 20);
            m.stepSeconds(1);
            return m;
        };

        const mA = await runToSave();
        const saved = serializeMatch({ world: mA.world, match: mA.match });
        mA.stepSeconds(5);
        const expectedHash = hashSimState(mA.world, mA.match);

        const prevWorld = new World({ seed: 195612 });
        const { match: restoredMatch } = deserializeMatch(saved, { world: prevWorld });
        const restoredGun = [...prevWorld.entities].find((e) => e.getComponent(BuildingComponent)?.buildingType === "railway-siege-gun");
        expect(restoredGun).toBeDefined();
        expect(restoredGun.getComponent(BuildingComponent).stratosphericSiegeGun).toMatchObject({ minRangeTiles: 10, maxRangeTiles: 64 });
        expect(restoredGun.getComponent(CombatComponent).weapon.id).toBe("stratospheric-shell");
        expect(restoredMatch).toBeDefined();

        // Identical fresh run matches deterministic state hash.
        const mC = await runToSave();
        mC.stepSeconds(5);
        expect(hashSimState(mC.world, mC.match)).toBe(expectedHash);
    });
});
