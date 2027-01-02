/**
 * What the base adviser knows (LL02): stocks, power, what stands, what can be made, pits nobody digs, and the enemies
 * that the side has seen. Plain data, read once for each question; it changes nothing in the match.
 */

import { BuildingComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { MobileMineComponent, SOLID_SEAM_RESOURCES } from "../../ecs/economy/MobileMineSystem.js";
import { findUnitForFaction, producerCapabilityForUnit, resolveForFaction } from "../../data/capabilities.js";
import { isWorkVehicle } from "../../ecs/economy/workVehicleRules.js";
import { getFactionResources } from "../../game/matchState.js";
import { compassOf } from "../../game/placeWords.js";
import { nearestFreePit } from "../../ui/oreHint.js";
import { nameWithoutSide } from "../../ui/techTreeModel.js";

/** Buildings that the rules ask for by their work; each side has its own. */
const ROLES = ["power", "refinery", "barracks", "factory", "radar", "repair", "turret", "aa-site", "airfield"];

const nameOf = (id, defs) => nameWithoutSide(defs.get(id)?.name ?? id);

/**
 * @param {object} context
 * @param {BaseBuildingSystem} context.base
 * @param {object[]} [context.shortages] - from `ShortageTracker.getActiveShortages`
 * @param {object[]} [context.stripMines]
 */
export function baseFacts({ base, side, power = null, shortages = [], stripMines = [] }) {
    const { world, match, buildingDefs, unitDefs, rules } = base;
    const faction = base.factionOf(side);
    const { tileSize, width, height } = base.tileMap;
    const buildings = {};
    const units = {};
    const digs = new Set();
    let waiting = 0;
    let minesOnWay = 0;
    let fighters = 0;
    let home = null;
    let idleMine = null; // a mobile mine that waits for a place
    for (const entity of world.entities) {
        if (!entity.active || entity.destroyed) continue;
        const building = entity.getComponent(BuildingComponent);
        const unit = entity.getComponent(UnitComponent);
        const owner = building ?? unit;
        if (!owner || (owner.playerId ?? owner.faction) !== side) continue;
        const mine = entity.getComponent(MobileMineComponent);
        if (mine?.unpacked) digs.add(mine.resourceType);
        else if (mine && mine.unitType !== "oil-rig") {
            if (entity.getComponent("MovementComponent")?.isMoving) minesOnWay++;
            else idleMine ??= entity.id;
        }
        if (building) {
            if (building.constructing) waiting++;
            buildings[building.buildingType] = (buildings[building.buildingType] ?? 0) + 1;
            if (building.isHeadquarters) home ??= entity.getComponent(TransformComponent);
        } else {
            units[unit.unitType] = (units[unit.unitType] ?? 0) + 1;
            if (!isWorkVehicle(entity) && entity.hasComponent("CombatComponent")) fighters++;
        }
    }

    const costsOf = (def) => Object.fromEntries(Object.entries(def?.costs ?? {}).filter(([, amount]) => amount > 0));
    const itemOf = (category, defs) => ({ id, unlocked, missing, missingTier }) => ({ id, category, name: nameOf(id, defs), costs: costsOf(defs.get(id)), fights: Boolean(defs.get(id)?.weapon), unlocked, missing, missingTier });
    const canMake = (id) => base.producersOf(side, producerCapabilityForUnit(unitDefs.get(id))).length > 0;
    const hasYard = base.yardsOf(side).length > 0;
    const options = [
        ...base.optionsOf(side).map(itemOf("building", buildingDefs)).map((item) => ({ ...item, unlocked: item.unlocked && hasYard })),
        ...base.unitOptionsOf(side).map(itemOf("unit", unitDefs)).map((item) => ({ ...item, unlocked: item.unlocked && canMake(item.id) }))
    ];

    const line = base.yardOf(side);
    const queued = [...line.queue.items.map(({ itemId }) => itemId), ...line.readyEntries.map(({ itemId }) => itemId)];
    const pits = {};
    for (const type of SOLID_SEAM_RESOURCES) {
        if (digs.has(type) || !home) continue;
        const pit = nearestFreePit(world, stripMines, type, home.x / tileSize, home.y / tileSize);
        if (pit) pits[type] = { tiles: Math.round(pit.distance), direction: compassOf(pit.dx, pit.dy), x: (pit.site.centerX + 0.5) * tileSize, y: (pit.site.centerY + 0.5) * tileSize };
    }
    const total = power?.powerOf(side)?.total;
    const orders = world.groupTaskSystem;
    const knownEnemies = orders ? [...orders.knownBuildings(side)].length : 0;
    const enemiesInSight = orders ? orders.sightOf(side).filter(({ isMobile }) => isMobile).length : 0;
    const next = base.nextResearchOf(side);

    return {
        faction, minutes: Math.floor((world.simTimeMs ?? 0) / 60000), size: { width, height },
        stocks: Object.fromEntries(Object.entries(getFactionResources(match, side)).filter(([id, amount]) => rules.resources?.[id] && Number.isFinite(amount)).map(([id, amount]) => [id, Math.floor(amount)])),
        power: total ? { made: Math.round(total.totalProduced), used: Math.round(total.totalConsumed) } : { made: 0, used: 0 },
        hasYard, idleMine, minesOnWay, buildings, units, fighters, waiting, queued,
        ready: line.readyEntries.map(({ itemId }) => nameOf(itemId, buildingDefs)), options, pits,
        digs: [...digs],
        roles: Object.fromEntries(ROLES.map((role) => [role, resolveForFaction(role, "buildings", faction, buildingDefs)])),
        mineUnit: findUnitForFaction(unitDefs, faction, "mobile-mine")?.id ?? null,
        shortages: shortages.map(({ resource, title, detail, help, active }) => ({ resource, title, detail, help, active: Boolean(active) })),
        tier: base.currentTierOf(side),
        research: base.researchOf(side)?.tier ?? null,
        next: next ? { tier: next.tier, canStart: Boolean(next.canStart), missing: [...(next.missingBuildings ?? [])], costs: next.costs ?? {} } : null,
        knownEnemies, enemiesInSight
    };
}

const list = (counts) => Object.entries(counts).map(([id, count]) => `${count} ${id}`).join(", ") || "none";
const costText = (costs) => Object.entries(costs).map(([id, amount]) => `${amount} ${id}`).join("+") || "free";

/** The same in words, for a model. It never names anything that the player can't see. */
export function factsText(facts) {
    const open = facts.options.filter(({ unlocked }) => unlocked);
    const locked = facts.options.filter(({ unlocked, missing, missingTier }) => !unlocked && missing.length + (missingTier ? 1 : 0) === 1).slice(0, 10);
    return [
        `Time: ${facts.minutes} min. Technology tier ${facts.tier}${facts.research ? `, research of tier ${facts.research} runs` : facts.next ? `; tier ${facts.next.tier} research ${facts.next.canStart ? "can start" : `needs ${facts.next.missing.join(", ")}`}, costs ${costText(facts.next.costs)}` : ""}.`,
        `Stocks: ${Object.entries(facts.stocks).map(([id, amount]) => `${id} ${amount}`).join(", ")}.`,
        `Power: ${facts.power.used} used of ${facts.power.made} made.`,
        `Headquarters: ${facts.hasYard ? "yes" : "none, the builder must unpack first"}. Buildings: ${list(facts.buildings)}${facts.waiting ? ` (${facts.waiting} not finished)` : ""}. In the building queue: ${facts.queued.join(", ") || "nothing"}.${facts.ready.length > 0 ? ` Finished, the player must still choose its place: ${facts.ready.join(", ")}.` : ""}`,
        `Units: ${list(facts.units)}; ${facts.fighters} of them fight.`,
        `Digs: ${facts.digs.join(", ") || "nothing"}. Free pits: ${Object.entries(facts.pits).map(([type, { tiles, direction }]) => `${type} ${tiles} tiles ${direction}`).join(", ") || "none"}. A mobile mine ${facts.idleMine ? "waits for a place" : facts.minesOnWay ? "is on its way to a pit" : "is not free"}.`,
        `Shortages now: ${facts.shortages.map(({ title, detail }) => `${title}${detail ? ` (${detail})` : ""}`).join("; ") || "none"}.`,
        `Enemy: ${facts.knownEnemies} buildings seen so far, ${facts.enemiesInSight} units in sight.`,
        `Can be made now (id: cost): ${open.map(({ id, costs }) => `${id}: ${costText(costs)}`).join("; ") || "nothing"}.`,
        locked.length > 0 ? `Needs one more step: ${locked.map(({ id, missing, missingTier }) => `${id} (${missing[0] ?? `tier ${missingTier}`})`).join(", ")}.` : ""
    ].filter(Boolean).join("\n");
}
