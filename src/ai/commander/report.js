/**
 * What a side knows, in under 1,500 tokens, for a model to read (LC04, LL02). Only what its units see or saw goes in:
 * no names of players, no files, and nothing behind the fog. Places are tiles, with 0,0 in the north-west.
 */

import { BuildingComponent, CombatComponent, HealthComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { isBarrier, kindOf } from "../../ecs/orders/GroupTaskSystem.js";
import { Group } from "../../ecs/orders/groupTasks/Group.js";
import { isWorkVehicle } from "../../ecs/economy/workVehicleRules.js";

const MOST_ENEMIES = 24;
const MOST_BUILDINGS = 16;
const MOST_OWN = 16;
const at = (entity) => entity.getComponent(TransformComponent);

function counted(names) {
    const counts = new Map();
    for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([name, count]) => `${count} ${name}`).join(", ");
}

/** Where a place lies on the map, in words: "north-west", "centre". */
export function areaOf({ x, y }, { width, height }) {
    const third = (value, size, low, high) => (value < size * 0.37 ? low : value > size * 0.63 ? high : "");
    const words = [third(y, height, "north", "south"), third(x, width, "west", "east")].filter(Boolean);
    return words.join("-") || "centre";
}

/**
 * @param {{world: World, match: object, side: string, units: Entity[]}} context - `units` is the group that gets a command
 * @returns {{text: string, targets: Set<number>, wards: Set<number>, size: {width: number, height: number}, tileSize: number}}
 *   `targets` and `wards` are the only ids that an answer may name
 */
export function situationReport({ world, match, side, units }) {
    const system = world.groupTaskSystem;
    const { tileSize, width, height } = system.map;
    const size = { width, height };
    const tile = ({ x, y }) => ({ x: Math.floor(x / tileSize), y: Math.floor(y / tileSize) });
    const spot = (place) => `${tile(place).x},${tile(place).y}`;
    const centre = Group.middle(units.map(at));
    const near = (a, b) => Group.far(a, centre) - Group.far(b, centre) || a.id - b.id;
    const typeOf = (entity) => entity.getComponent(BuildingComponent)?.buildingType ?? entity.getComponent(UnitComponent)?.unitType ?? "unit";
    const healthOf = (entity) => {
        const health = entity.getComponent(HealthComponent);
        return health ? Math.round(100 * health.currentHealth / Math.max(1, health.maxHealth)) : 100;
    };

    const targets = new Set();
    const wards = new Set();
    const lines = [`Map: ${width} by ${height} tiles. Time: ${Math.floor((world.simTimeMs ?? 0) / 60000)} min.`];

    const arms = ["tank", "infantry", "artillery", "air", "ship", "truck"].filter((kind) => units.some((entity) => kindOf(entity, tileSize) === kind));
    const has = [units.some(Group.isEngineer) && "engineers", units.some(Group.hitsAir) && "anti-aircraft guns", !units.some((entity) => entity.getComponent(CombatComponent)?.damage > 0) && "no guns at all"].filter(Boolean);
    const health = Math.round(units.reduce((sum, entity) => sum + healthOf(entity), 0) / Math.max(1, units.length));
    if (units.length === 0) lines.push("Your group: nobody yet.");
    else lines.push(`Your group: ${counted(units.map(typeOf))} (${[...arms, ...has].join(", ")}), health ${health}%, at ${spot(centre)} (${areaOf(tile(centre), size)}).`);

    const base = system.baseOf(side);
    if (base.length > 0) {
        const middle = Group.middle(base.map(at));
        lines.push(`Own base: ${counted(base.map(typeOf))}, around ${spot(middle)} (${areaOf(tile(middle), size)}).`);
    } else lines.push("Own base: none.");
    const inGroup = new Set(units.map(({ id }) => id));
    const own = system.ownOf(side).filter((entity) => entity.hasComponent(UnitComponent) && !inGroup.has(entity.id))
        .map((entity) => ({ id: entity.id, entity, x: at(entity).x, y: at(entity).y })).sort(near);
    const shown = [...own.filter(({ entity }) => isWorkVehicle(entity)), ...own.filter(({ entity }) => !isWorkVehicle(entity))].slice(0, MOST_OWN);
    for (const { id } of shown) wards.add(id);
    if (shown.length > 0) lines.push(`Other own units: ${shown.map(({ id, entity, x, y }) => `#${id} ${typeOf(entity)} ${spot({ x, y })} ${healthOf(entity)}%`).join("; ")}.`);

    const sight = system.sightOf(side).filter((enemy) => !enemy.isBarrier);
    const enemies = sight.filter(({ isMobile }) => isMobile).sort(near);
    for (const { id } of enemies.slice(0, MOST_ENEMIES)) targets.add(id);
    lines.push(enemies.length > 0
        ? `Enemy units in sight (${counted(enemies.map(({ kind }) => kind))}): ${enemies.slice(0, MOST_ENEMIES).map(({ id, type, kind, x, y, dps }) => `#${id} ${type} (${kind}${dps > 0 ? "" : ", no guns"}) ${spot({ x, y })}`).join("; ")}.`
        : "Enemy units in sight: none.");
    const known = [...system.knownBuildings(side)].filter(({ type }) => !isBarrier({ buildingType: type })).sort(near);
    for (const { id } of known.slice(0, MOST_BUILDINGS)) targets.add(id);
    if (known.length > 0) {
        const middle = Group.middle(known);
        lines.push(`Enemy buildings seen so far: ${known.length}, around ${spot(middle)} (${areaOf(tile(middle), size)}): ${known.slice(0, MOST_BUILDINGS).map(({ id, type, x, y, range }) => `#${id} ${type}${range > 0 ? " (shoots)" : ""} ${spot({ x, y })}`).join("; ")}.`);
    } else lines.push("Enemy buildings seen so far: none. Where the enemy base is, is not known.");

    for (const report of (match.groupTasks?.reports ?? []).filter((entry) => entry.side === side).slice(-3)) {
        lines.push(`Finished earlier: ${report.task}, result ${report.result}, ${report.left} of ${report.size} units left.`);
    }
    return { text: lines.join("\n"), targets, wards, size, tileSize };
}
