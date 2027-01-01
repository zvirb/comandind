/**
 * Which units of a computer player escort which others (U47): work vehicles far from the base first, then the slow guns
 * of an attack. Who guards whom is read from the units themselves, so a loaded match goes on with the same escorts.
 */

import { AIComponent, CombatComponent, CommandComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { sideOf } from "../../ecs/combat/targeting.js";
import { classifyMarchRole } from "../../ecs/formationMath.js";

/** A work vehicle this many tiles from every own building gets a guard, and keeps it until it is this near again. */
const FAR_TILES = 16;
const NEAR_TILES = 9;
/** ...as long as an enemy is known this near to it. An escort costs speed, so a quiet field needs none. */
const DANGER_TILES = 30;
/** Of its armed units, a computer player lends this share at most, and none before it has enough for its base. */
const MOST_SHARE = 0.2;
const MIN_ARMED = 6;

/** Whom this unit escorts by order, or null. */
export const wardIdOf = (entity) => (entity.getComponent(CommandComponent)?.currentCommand === "guard" ? entity.getComponent(AIComponent)?.escortTargetId ?? null : null);

/**
 * @param {object} state
 * @param {Iterable<object>} state.entities
 * @param {{ x: number, y: number }[]} state.buildings own ones
 * @param {{ id: number, x: number, y: number, entity: object }[]} state.armed own fighting units
 * @param {(unit: object) => boolean} state.isFree may be sent as a guard now
 * @param {Set<number>} state.attackers ids of the units that are attacking now
 * @param {{ x: number, y: number }[]} state.dangers where enemies that can shoot were last seen
 * @param {number|null} [state.skip] a unit whose escorts are chosen elsewhere
 * @returns {{ guards: { id: number, wardId: number }[], sent: { id: number, wardId: number }[], released: number[] }} all
 *   that escort from now on, those that need the order, and those that go home
 */
export function chooseEscorts({ entities, playerId, buildings, armed, isFree, attackers, dangers, tileSize, skip = null }) {
    const fromBase = ({ x, y }) => Math.min(...buildings.map((home) => Math.sqrt((home.x - x) ** 2 + (home.y - y) ** 2) / tileSize));
    const now = new Map();
    for (const unit of armed) {
        const wardId = wardIdOf(unit.entity);
        if (wardId !== null && wardId !== skip) now.set(unit.id, wardId);
    }
    const guarded = new Set(now.values());
    const wards = [];
    for (const entity of buildings.length > 0 ? entities : []) {
        const unit = entity.active ? entity.getComponent(UnitComponent) : null;
        if (!unit || entity.id === skip || entity.deployed || sideOf(entity) !== playerId) continue;
        const role = classifyMarchRole(entity, tileSize);
        const isWorker = role === "truck" && !entity.hasComponent(CombatComponent);
        if (!isWorker && !(role === "gun" && attackers.has(entity.id))) continue;
        const { x, y } = entity.getComponent(TransformComponent);
        const far = fromBase({ x, y });
        if (isWorker && !dangers.some((enemy) => (enemy.x - x) ** 2 + (enemy.y - y) ** 2 <= (DANGER_TILES * tileSize) ** 2)) continue;
        if (far >= (guarded.has(entity.id) ? NEAR_TILES : FAR_TILES)) wards.push({ id: entity.id, x, y, far, isWorker });
    }
    wards.sort((a, b) => b.isWorker - a.isWorker || b.far - a.far || a.id - b.id);
    const most = armed.length >= MIN_ARMED ? Math.floor(armed.length * MOST_SHARE) : 0;
    const guards = [];
    const sent = [];
    const taken = new Set();
    for (const ward of wards) {
        if (guards.length >= most) break;
        let guard = armed.find(({ id }) => now.get(id) === ward.id && !taken.has(id));
        if (!guard) {
            let best = Infinity;
            for (const unit of armed) {
                if (taken.has(unit.id) || now.has(unit.id) || attackers.has(unit.id) || classifyMarchRole(unit.entity, tileSize) === "gun" || !isFree(unit)) continue;
                const way = (unit.x - ward.x) ** 2 + (unit.y - ward.y) ** 2;
                if (way < best) [best, guard] = [way, unit];
            }
            if (!guard) break;
            sent.push({ id: guard.id, wardId: ward.id });
        }
        taken.add(guard.id);
        guards.push({ id: guard.id, wardId: ward.id });
    }
    return { guards, sent, released: [...now.keys()].filter((id) => !taken.has(id)).sort((a, b) => a - b) };
}
