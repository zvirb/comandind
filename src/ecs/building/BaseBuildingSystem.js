/**
 * Building a base in a running match: the headquarters builds one building
 * after another, and a finished one waits until the player puts it down.
 * Lines between two buildings (see NetworkLines) are paid and put up at once.
 *
 * Everything comes in as commands, so it replays and saves like other orders.
 * The queue and the finished buildings live in `match.construction`.
 */

import { BuildingComponent, HealthComponent } from "../Component.js";
import { System } from "../System.js";
import { COMMAND_TYPES } from "../../core/CommandSystem.js";
import { FACTION_IDS } from "../../data/gameData.js";
import { canFactionAfford, getFactionResources, spendFactionResources } from "../../game/matchState.js";
import { getMissingResources } from "../../game/resources.js";
import { LINE_REASONS, LinePostComponent, linesOf, suggestLine } from "../economy/NetworkLines.js";
import { getResourceDisplayName } from "../economy/StockpileSpending.js";
import { PLACEMENT_REASONS, evaluateBuildingPlacement, extractFriendlyBuildingFootprints } from "./placementRules.js";
import { ProductionQueue, countActiveFactories } from "./ProductionQueue.js";
import { buildOptions, ownedBuildings } from "./techTree.js";

export const BUILDER_TYPE = "hq";
/** DS20: about one second of building for every 80 credits, never under 3 seconds. */
const CREDITS_PER_SECOND = 80;
const MIN_BUILD_SECONDS = 3;

/** What the player reads when a building or a line can't be made. */
export const BUILD_MESSAGES = Object.freeze({
    "no-headquarters": "Unpack your builder into a headquarters first.",
    "queue-full": "The headquarters has five buildings waiting already.",
    [PLACEMENT_REASONS.OUT_OF_BOUNDS]: "That is off the map.",
    [PLACEMENT_REASONS.BLOCKED_TERRAIN]: "You can't build on this ground.",
    [PLACEMENT_REASONS.ELEVATION_MISMATCH]: "The ground is not level here.",
    [PLACEMENT_REASONS.OCCUPIED_BUILDING]: "A building is in the way.",
    [PLACEMENT_REASONS.OCCUPIED_UNIT]: "A unit is in the way.",
    [PLACEMENT_REASONS.TOO_FAR_FROM_BASE]: "Too far from your base.",
    [LINE_REASONS.SAME_END]: "Pick two different buildings for the line.",
    [LINE_REASONS.WRONG_END]: "This line runs from one of your substations to another.",
    [LINE_REASONS.TOO_LONG]: "Too far apart for one line. Put another substation on the way.",
    [LINE_REASONS.SPAN]: "Two pylons are too far apart. Put one in between.",
    [LINE_REASONS.BLOCKED]: "The gap is too wide to cross here. Drag the line another way.",
    [LINE_REASONS.STANDS]: "These two are already joined."
});

export function buildTimeMs(def) {
    if (def.buildTime) return def.buildTime * 1000;
    return Math.max(MIN_BUILD_SECONDS, Math.round((def.cost || 0) / CREDITS_PER_SECOND)) * 1000;
}

export class BaseBuildingSystem extends System {
    /**
     * @param {object} options
     * @param {Map<string, object>} options.buildingDefs
     * @param {(faction: string, message: string) => void} [options.onRefused]
     * @param {(faction: string, buildingType: string) => void} [options.onReady]
     */
    constructor(world, { match, tileMap, entityFactory, buildingDefs, rules, power = null, onRefused = null, onReady = null }) {
        super(world);
        this.requiredComponents = [BuildingComponent];
        this.priority = 2.6;
        Object.assign(this, { match, tileMap, entityFactory, buildingDefs, rules, power, onRefused, onReady });
        if (!match.construction) match.construction = {};
    }

    /** The faction's `{ queue, ready }`: what is being built, and finished building types to put down. */
    yardOf(faction) {
        const all = this.match.construction;
        if (!all[faction]) {
            all[faction] = { queue: new ProductionQueue({ faction, producerType: BUILDER_TYPE }), ready: [] };
        } else if (!(all[faction].queue instanceof ProductionQueue)) { // from a saved match
            all[faction].queue = Object.assign(new ProductionQueue({ faction, producerType: BUILDER_TYPE }), all[faction].queue);
        }
        return all[faction];
    }

    /** What the faction can build, with what is missing for the rest. */
    optionsOf(faction) {
        const defs = [...this.buildingDefs.values()]
            .filter((def) => def.id !== BUILDER_TYPE && def.buildMenu !== false && def.factions.includes(faction));
        return buildOptions(defs, this.rules.techTiers, ownedBuildings(this.entities, faction));
    }

    /** Where this building type may be put: near any own building; a substation also within a line of another source. */
    footprintsNear(faction, buildingType) {
        const own = extractFriendlyBuildingFootprints(this.entities, faction, this.tileMap.tileSize, this.buildingDefs);
        const bases = own.filter((building) => this.buildingDefs.get(building.buildingType)?.buildMenu !== false);
        const reach = Object.values(this.rules.lines || {}).find((line) => line.ends.includes(buildingType))?.maxTiles;
        if (!reach) return bases;
        return bases.map((building) => (this.buildingDefs.get(building.buildingType).powerRange
            // Edge to edge is a little less than the middle to middle that a line is measured by
            ? { ...building, buildRadiusTiles: reach - 4 }
            : building));
    }

    evaluate(faction, buildingType, tx, ty) {
        const { width, height } = this.buildingDefs.get(buildingType);
        return evaluateBuildingPlacement({
            tileMap: this.tileMap, tx, ty, width, height, friendlyBuildings: this.footprintsNear(faction, buildingType)
        });
    }

    planLine(faction, { kind, fromId, toId, via, manual }) {
        const rule = this.rules.lines?.[kind];
        if (!rule) return { ok: false, reason: LINE_REASONS.WRONG_END, points: [] };
        const [a, b] = [fromId, toId].map((id) => this.world.getEntityById(id));
        return suggestLine({ world: this.world, tileMap: this.tileMap, kind, rule, a, b, faction, via, manual });
    }

    refuse(faction, reason) {
        this.onRefused?.(faction, BUILD_MESSAGES[reason] || reason);
        return false;
    }

    /** Take a command's event (see executeCommand). Returns whether it was carried out. */
    handleCommand({ type, playerId: faction, ...order }) {
        if (!FACTION_IDS.includes(faction)) return false;
        if (type === COMMAND_TYPES.BUILD && order.category === "building") return this.startBuilding(faction, order.itemId);
        if (type === COMMAND_TYPES.CANCEL_BUILD) return this.cancelBuilding(faction, order.itemId);
        if (type === COMMAND_TYPES.PLACE_BUILDING) return this.placeBuilding(faction, order.buildingType, order.tileX, order.tileY);
        if (type === COMMAND_TYPES.BUILD_LINE) return this.buildLine(faction, order);
        return false;
    }

    startBuilding(faction, buildingType) {
        if (countActiveFactories(this.entities, faction, BUILDER_TYPE) === 0) return this.refuse(faction, "no-headquarters");
        const option = this.optionsOf(faction).find(({ id }) => id === buildingType);
        if (!option) return false;
        if (!option.unlocked) {
            const names = option.missing.map((id) => this.buildingDefs.get(id)?.name || id);
            return this.refuse(faction, `Build first: ${names.join(", ")}.`);
        }
        const { queue, ready } = this.yardOf(faction);
        if (queue.length + ready.length >= queue.maxLength) return this.refuse(faction, "queue-full");
        const def = this.buildingDefs.get(buildingType);
        return queue.enqueue({
            itemId: buildingType,
            category: "building",
            costs: def.costs,
            buildTimeMs: this.match.instantBuild ? 1 : buildTimeMs(def)
        }).ok;
    }

    cancelBuilding(faction, buildingType) {
        return this.yardOf(faction).queue.cancel(this.match, buildingType).ok;
    }

    placeBuilding(faction, buildingType, tx, ty) {
        const { ready } = this.yardOf(faction);
        const index = ready.indexOf(buildingType);
        if (index < 0 || !Number.isInteger(tx) || !Number.isInteger(ty)) return false;
        const check = this.evaluate(faction, buildingType, tx, ty);
        if (!check.valid) return this.refuse(faction, check.reason);
        ready.splice(index, 1);
        this.putUp(buildingType, faction, check.footprint);
        return true;
    }

    putUp(buildingType, faction, { tx, ty, width, height }) {
        const { tileSize } = this.tileMap;
        return this.entityFactory.createBuilding(
            buildingType, (tx + width / 2) * tileSize, (ty + height / 2) * tileSize, faction
        );
    }

    buildLine(faction, order) {
        const { kind } = order;
        const plan = this.planLine(faction, order);
        if (!plan.ok) return this.refuse(faction, plan.reason);
        if (!canFactionAfford(this.match, faction, plan.costs)) {
            const missing = getMissingResources(getFactionResources(this.match, faction), plan.costs);
            const short = Object.entries(missing).filter(([, amount]) => amount > 0)
                .map(([id, amount]) => `${Math.ceil(amount)} ${getResourceDisplayName(id).toLowerCase()}`);
            return this.refuse(faction, `This line needs ${short.join(" and ")} more.`);
        }
        spendFactionResources(this.match, faction, plan.costs);
        for (const { index, tx, ty } of plan.posts) {
            const post = this.putUp(this.rules.lines[kind].post, faction, { tx, ty, width: 1, height: 1 });
            post.addComponent(new LinePostComponent(kind, plan.from, plan.to, index, plan.tiles));
            this.world.refreshEntity(post);
        }
        // Posts that stood already learn where the new ones went
        const line = linesOf(this.world, faction).find(({ from, to, kind: k }) => k === kind && from === plan.from && to === plan.to);
        for (const post of line.posts.values()) post.getComponent(LinePostComponent).tiles = plan.tiles;
        if (this.power) this.power.dirty = true;
        return true;
    }

    /** Posts whose line lost an end for good come down with it. */
    dropLooseLines(faction) {
        for (const line of linesOf(this.world, faction)) {
            if ([line.from, line.to].every((id) => this.world.getEntityById(id)?.active)) continue;
            for (const post of line.posts.values()) post.getComponent(HealthComponent).takeDamage(Infinity);
        }
    }

    update(deltaTime) {
        for (const faction of FACTION_IDS) {
            if (this.world.tick % 15 === 0) this.dropLooseLines(faction);
            if (!this.match.construction[faction]) continue;
            const { queue, ready } = this.yardOf(faction);
            if (queue.length === 0) continue;
            const yards = countActiveFactories(this.entities, faction, BUILDER_TYPE);
            const { completed } = queue.update(deltaTime * 1000, this.match, yards);
            for (const { itemId } of completed) {
                ready.push(itemId);
                this.onReady?.(faction, itemId);
            }
        }
    }
}
