import { areSidesEnemies, distanceToEdge, hitOn, sideOf } from "./targeting.js";
import { adjustSquashHeadSplashDamage } from "./squashHeadAndWireMissile.js";

/**
 * Area damage: what an explosion does to everything around it.
 *
 * No PIXI or DOM access. Distances are in pixels, except a weapon's own
 * `splash.radius`, which is in tiles as in weapons.json.
 *
 * Who is hit, as in the original game: units and buildings of every side, the
 * shooter's own included, and neutral ones such as Visceroids. Never the shooter
 * itself, a resource such as crystals or a herd, or something the weapon can't
 * shoot at (a shell on the ground leaves aircraft alone).
 */

/**
 * Share of the damage left at a distance from the centre: all of it at the
 * centre, falling in a straight line to `edgeDamage` at the edge, none beyond.
 */
export function splashShare({ radius, edgeDamage }, distance) {
    if (distance > radius) return 0;
    return 1 - (1 - edgeDamage) * (distance / radius);
}

/**
 * Everything an explosion hurts and by how much. A building counts once, from
 * the edge nearest to the explosion. Nothing is damaged yet.
 *
 * @param {object} shot - x, y, weapon, attacker, attackerId, attackerSide,
 *   canAttackGround and canAttackAir
 * @param {TargetGrid} grid
 * @param {object} options
 * @param {number} options.tileSize - pixels
 * @param {boolean} options.friendlyFire - false spares the shooter's own side
 * @returns {{target: Entity, damage: number}[]} oldest target first
 */
export function splashHits(shot, grid, { tileSize, friendlyFire, directTarget = null }) {
    const { radius, edgeDamage } = shot.weapon.splash;
    const splash = { radius: radius * tileSize, edgeDamage };
    const hits = [];
    for (const { entity, x, y, halfW, halfH } of grid.within(shot.x, shot.y, splash.radius)) {
        // The id too: a dead shooter's object may already be something else (ObjectPool)
        if (entity === shot.attacker && entity.id === shot.attackerId) continue;
        const targetSide = sideOf(entity);
        if (!friendlyFire && shot.attackerSide !== null && targetSide !== null && !areSidesEnemies(targetSide, shot.attackerSide, shot.attacker?.world)) continue;
        const distance = distanceToEdge(shot.x, shot.y, { x, y, halfW, halfH });
        const rawDamage = hitOn(shot, entity, splashShare(splash, distance));
        const damage = adjustSquashHeadSplashDamage(shot, entity, rawDamage, directTarget);
        if (damage > 0) hits.push({ target: entity, damage });
    }
    return hits;
}
