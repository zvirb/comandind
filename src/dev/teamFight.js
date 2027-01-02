/** Staged fights with the real units, for the tests of the team behaviours (U53 and those after it). Node only. */
import fs from "node:fs";
import path from "node:path";
import { CommandSystem } from "../core/CommandSystem.js";
import { normalizeDefinitions } from "../data/gameData.js";
import { HealthComponent, TransformComponent, UnitComponent } from "../ecs/Component.js";
import { Entity } from "../ecs/Entity.js";
import { EntityFactory } from "../ecs/EntityFactory.js";
import { PathfindingSystem } from "../ecs/PathfindingSystem.js";
import { AISystem, CombatSystem, MovementSystem, UnitMovementSystem } from "../ecs/System.js";
import { World } from "../ecs/World.js";
import { StealthSystem } from "../ecs/StealthSystem.js";
import { InfantrySuppressionSystem } from "../ecs/combat/InfantrySuppressionSystem.js";
import { ProjectileSystem } from "../ecs/combat/ProjectileSystem.js";
import { resolveWarheads } from "../ecs/combat/damage.js";
import { resolveWeapons } from "../ecs/combat/weapons.js";
import { CheckFirst } from "../ecs/teams/CheckFirst.js";
import { Leapfrog } from "../ecs/teams/Leapfrog.js";
import { ShareTargets } from "../ecs/teams/ShareTargets.js";
import { ShieldEachOther } from "../ecs/teams/ShieldEachOther.js";
import { TakeTurns } from "../ecs/teams/TakeTurns.js";
import { ThickSide } from "../ecs/teams/ThickSide.js";
import { Umbrella } from "../ecs/teams/Umbrella.js";
import { TeamSystem } from "../ecs/teams/TeamSystem.js";
import { TeamworkSystem } from "../ecs/teams/TeamworkSystem.js";
import { UnitTransportSystem } from "../ecs/transport/UnitTransportSystem.js";
import { MineSystem } from "../ecs/combat/MineSystem.js";
import { Mines } from "../ecs/teams/Mines.js";
import { Retreat } from "../ecs/teams/Retreat.js";
import { SmokeSystem } from "../ecs/combat/SmokeSystem.js";
import { createMatchState } from "../game/matchState.js";
import { mapFrom } from "./testMaps.js";

export const T = 48;
const [A, B] = ["factionA", "factionB"];
let data = null;

/** The game's own units, weapons and rules, read from the data files once. */
export function realData() {
    if (data) return data;
    const read = (name) => JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "public/assets/data", name), "utf8"));
    const warheads = normalizeDefinitions(read("warheads.json"));
    const weapons = resolveWarheads(normalizeDefinitions(read("weapons.json")), warheads);
    const units = resolveWeapons(normalizeDefinitions(read("units.json")), weapons);
    const buildings = resolveWeapons(normalizeDefinitions(read("buildings.json")), weapons);
    data = {
        units, buildings, weapons, warheads, rules: read("rules.json"), emotions: {},
        factions: normalizeDefinitions(read("factions.json")), armour: normalizeDefinitions(read("armour.json")),
        getTileSize: () => T, getFactionColor: () => 0xffffff, getPlaceholderTexture: () => null,
        getUnitInfo: (id) => units.get(id) ?? null, getBuildingInfo: (id) => buildings.get(id) ?? null
    };
    return data;
}

/** A small battlefield. `acts` are the sides whose teams shield each other, `turns` those whose tanks turn
 * their thick side, `swaps` those who take turns at the front, `covers` those whose anti-aircraft guns
 * spread out, `shares` those who share their targets, `leaps` those who move by halves,
 * `retreats` those who cover their retreat, `mined` those who know what to do about mines,
 * `checks` those who check a place first. */
export function field({ rows = null, width = 50, height = 30, seed = 1, acts = [A], turns = [], swaps = [], covers = [], shares = [], leaps = [], retreats = [], mined = [], checks = [] } = {}) {
    Entity.nextId = 1;
    const gameData = realData();
    const map = mapFrom(rows ?? Array.from({ length: height }, () => ".".repeat(width)));
    const world = new World({ seed });
    world.tileMap = map;
    const match = createMatchState({ factions: [A, B] });
    const pathfinding = new PathfindingSystem(world, map);
    const projectiles = new ProjectileSystem(world, { tileMap: map, tileSize: T, combatRules: gameData.rules.combat });
    const stealth = new StealthSystem(world, { tileSize: T, unitDefs: gameData.units, buildingDefs: gameData.buildings });
    stealth.attachProjectileSystem(projectiles);
    const lying = new InfantrySuppressionSystem(world, { tileSize: T, unitDefs: gameData.units, projectileSystem: projectiles });
    const teamwork = new TeamworkSystem(world, { match, rules: { ...gameData.rules.teamwork, levels: gameData.rules.teamwork.levels.map((level) => ({ ...level, chance: 1 })) } });
    const shield = new ShieldEachOther(world, { tileMap: map, pathfinding, rules: gameData.rules.shield });
    const thick = new ThickSide(world, { eyes: shield, tileMap: map, rules: gameData.rules.thickSide, combatRules: gameData.rules.combat, hitSeconds: gameData.rules.teamwork.hitSeconds });
    const change = new TakeTurns(world, { eyes: shield, tileMap: map, pathfinding, rules: gameData.rules.takeTurns, repair: gameData.rules.repair });
    const umbrella = new Umbrella(world, { tileMap: map, pathfinding, rules: gameData.rules.umbrella });
    const sharing = new ShareTargets(world, { eyes: shield, tileMap: map, combatRules: gameData.rules.combat, rules: gameData.rules.shareTargets });
    const leapfrog = new Leapfrog(world, { eyes: shield, tileMap: map, match, rules: gameData.rules.leapfrog });
    const retreat = new Retreat(world, { eyes: shield, leapfrog, tileMap: map, rules: gameData.rules.retreat });
    const check = new CheckFirst(world, { eyes: shield, pathfinding, match, tileMap: map, rules: gameData.rules.check });
    const asked = [];
    const mines = new Mines(world, { pathfinding, match, tileMap: map, rules: gameData.rules.mines, onAsk: (ask) => asked.push(ask) });
    for (const [behaviour, sides] of [[shield, acts], [thick, turns], [change, swaps], [umbrella, covers], [sharing, shares], [leapfrog, leaps], [retreat, retreats], [mines, mined], [check, checks]]) {
        const { look } = behaviour;
        behaviour.look = (group) => (sides.includes(group.side) ? look.call(behaviour, group) : null);
        teamwork.register(behaviour);
    }
    for (const system of [stealth, new MovementSystem(world), new TeamSystem(world, { match, pathfinding, tileMap: map }), teamwork, pathfinding, new UnitMovementSystem(world),
        new CombatSystem(world, projectiles, { tileMap: map, combatRules: gameData.rules.combat }), projectiles, lying, new AISystem(world), new SmokeSystem(world, { match, tileSize: T }),
        new MineSystem(world, { match, tileMap: map, tileSize: T }), new UnitTransportSystem(world, { unitDefs: gameData.units, getNav: () => pathfinding.nav, tileSize: T })]) world.addSystem(system);
    const commands = new CommandSystem();
    const factory = new EntityFactory(world, gameData, null, { headless: true });
    const unit = (type, tx, ty, side = A) => factory.createPlayerUnit(type, (tx + 0.5) * T, (ty + 0.5) * T, side);
    const order = (type, units, payload, playerId = A) => commands.enqueue(type, { entityIds: units.map(({ id }) => id), ...payload }, { tick: world.tick + 1, playerId });
    const run = (seconds, each = () => false) => {
        for (let i = 0; i < Math.round(seconds * 15); i++) {
            commands.processTick(world.tick + 1, { world, match, pathfindingSystem: pathfinding });
            world.stepFixedTick(1 / 15);
            if (each(world.tick)) return;
        }
    };
    /** Make a team of them that acts every time and at once. */
    const team = (units, side = A, level = 1000) => {
        order("team", units, { action: "make" }, side);
        run(1 / 15);
        for (const entity of units) entity.getComponent(UnitComponent).teamwork = level;
    };
    return { world, map, match, commands, pathfinding, teamwork, shield, thick, change, umbrella, sharing, leapfrog, retreat, mines, check, asked, projectiles, unit, order, run, team };
}

export const at = (entity) => entity.getComponent(TransformComponent);

/** Who somebody was, for afterwards: a dead unit's object is used again for the next one. */
export const rollOf = (units) => units.map((entity) => ({ id: entity.id, cost: entity.getComponent(UnitComponent).cost, most: entity.getComponent(HealthComponent).maxHealth }));

export const aliveOf = (world, roll) => roll.map(({ id }) => world.getEntityById(id)).filter((entity) => entity?.active);

/** What a side has lost, in the cost of its units, damage counted by its share. */
export function lossOf(world, roll) {
    return roll.reduce((sum, { id, cost, most }) => {
        const entity = world.getEntityById(id);
        return sum + cost * (1 - (entity?.active ? Math.max(0, entity.getComponent(HealthComponent).currentHealth) / most : 0));
    }, 0);
}
