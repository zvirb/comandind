/**
 * Building a base in a running match: a headquarters builds one building after
 * another, and a finished one waits until the player puts it down. A second
 * headquarters has its own line and builds at the same time.
 * Lines between two buildings (see NetworkLines) are paid and put up at once.
 *
 * Each headquarters pays from the stock of its own base (see baseStocks.js).
 *
 * Everything comes in as commands, so it replays and saves like other orders.
 * The queue and the finished buildings live in `match.construction`.
 */

import { BuildingComponent, HealthComponent, TransformComponent } from "../Component.js";
import { FarmComponent } from "../ResourceComponents.js";
import { System } from "../System.js";
import { COMMAND_TYPES } from "../../core/CommandSystem.js";
import { FACTION_IDS } from "../../data/gameData.js";
import { atBase, baseAt, baseOfDepot, basesOf } from "../../game/baseStocks.js";
import { setLineOrder } from "../../game/lineOrders.js";
import { canFactionAfford, getFactionResources, spendFactionResources } from "../../game/matchState.js";
import { getMissingResources } from "../../game/resources.js";
import { addUpgrade, hasUpgrade, upgradeEffects, upgradesFor } from "../../game/upgrades.js";
import { LINE_REASONS, LinePostComponent, crosses, linesOf, planLine } from "../economy/NetworkLines.js";
import { getResourceDisplayName } from "../economy/StockpileSpending.js";
import { PLACEMENT_REASONS, evaluateBuildingPlacement, extractFriendlyBuildingFootprints } from "./placementRules.js";
import { ProductionQueue, activeProducers } from "./ProductionQueue.js";
import { buildOptions, ownedBuildings } from "./techTree.js";

export const BUILDER_TYPE = "hq";
/** DS20: about one second of building for every 80 credits, never under 3 seconds. */
const CREDITS_PER_SECOND = 80;
const MIN_BUILD_SECONDS = 3;

/** What the player reads when a building or a line can't be made. */
export const BUILD_MESSAGES = Object.freeze({
    "no-headquarters": "Unpack your builder into a headquarters first.",
    "queue-full": "This headquarters has five buildings waiting already.",
    [PLACEMENT_REASONS.OUT_OF_BOUNDS]: "That is off the map.",
    [PLACEMENT_REASONS.BLOCKED_TERRAIN]: "You can't build on this ground.",
    [PLACEMENT_REASONS.ELEVATION_MISMATCH]: "The ground is not level here.",
    [PLACEMENT_REASONS.OCCUPIED_BUILDING]: "A building is in the way.",
    [PLACEMENT_REASONS.OCCUPIED_UNIT]: "A unit is in the way.",
    [PLACEMENT_REASONS.TOO_FAR_FROM_BASE]: "Too far from your base.",
    [LINE_REASONS.SAME_END]: "Pick two different buildings for the line.",
    [LINE_REASONS.WRONG_END]: "This line can't end at that building.",
    [LINE_REASONS.TOO_LONG]: "Too far apart for one line.",
    [LINE_REASONS.SPAN]: "Two posts are too far apart. Put one in between.",
    [LINE_REASONS.BLOCKED]: "No way through here. Drag the line another way.",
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
    constructor(world, { match, tileMap, entityFactory, buildingDefs, rules, power = null, progress = null, onRefused = null, onReady = null }) {
        super(world);
        this.requiredComponents = [BuildingComponent];
        this.priority = 2.6;
        Object.assign(this, { match, tileMap, entityFactory, buildingDefs, rules, power, progress, onRefused, onReady });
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

    /** The transport upgrades the faction can still get, with what is missing. */
    upgradeOptionsOf(faction) {
        const open = upgradesFor(this.rules, faction).filter(({ id }) => !hasUpgrade(this.match, faction, id));
        return buildOptions(open, this.rules.techTiers, ownedBuildings(this.entities, faction));
    }

    /** Buildings still needed before this kind of line can be laid. */
    missingForLine(faction, kind) {
        const owned = ownedBuildings(this.entities, faction);
        return this.buildingDefs.get(this.rules.lines[kind].post).prerequisites.filter((id) => !owned.has(id));
    }

    /** What the item in the queue is: a building or an upgrade. */
    itemOf(id) {
        return this.buildingDefs.get(id) ?? this.rules.upgrades?.[id] ?? null;
    }

    unitHealth(unitId) {
        return this.entityFactory.gameData.getUnitInfo(unitId).health;
    }

    // ---- who pays ----------------------------------------------------------

    /** The headquarters that stand, oldest first. */
    yardsOf(faction) {
        return activeProducers(this.entities, faction, BUILDER_TYPE).map((id) => this.world.getEntityById(id));
    }

    /** What a headquarters is building, and what waits behind it. */
    lineOf(faction, yardId) {
        return this.yardOf(faction).queue.linesOf(activeProducers(this.entities, faction, BUILDER_TYPE)).get(yardId) ?? [];
    }

    /** The base that pays for a queue entry: the one of the headquarters it was ordered at, else the oldest with one. */
    payingBase(faction, { payer }) {
        return baseOfDepot(this.match, faction, payer)
            ?? baseOfDepot(this.match, faction, this.yardsOf(faction)[0]?.id)
            ?? basesOf(this.match, faction)[0] ?? null;
    }

    /** What the buildings ordered at a base still cost: `{ resource: amount }`. */
    needOf(faction, base) {
        const need = {};
        if (!this.match.construction[faction]) return need;
        for (const entry of this.yardOf(faction).queue.items) {
            if (this.payingBase(faction, entry) !== base) continue;
            for (const step of entry.build.schedule.slice(entry.build.completedSteps)) {
                for (const [type, amount] of Object.entries(step)) need[type] = (need[type] || 0) + amount;
            }
        }
        return need;
    }

    payFrom(faction) {
        return (match, entry, pay) => atBase(match, faction, this.payingBase(faction, entry), pay);
    }

    /** Where this building type may be put: near any own building; a substation also within a line of another source. */
    footprintsNear(faction, buildingType) {
        const own = extractFriendlyBuildingFootprints(this.entities, faction, this.tileMap.tileSize, this.buildingDefs);
        const bases = own.filter((building) => this.buildingDefs.get(building.buildingType)?.buildMenu !== false);
        const reach = Object.values(this.rules.lines || {}).find((line) => !line.carries && line.ends.includes(buildingType))?.maxTiles
            * upgradeEffects(this.match, faction, this.rules).length;
        if (!reach) return bases;
        return bases.map((building) => (this.buildingDefs.get(building.buildingType).powerRange
            // Edge to edge is a little less than the middle to middle that a line is measured by
            ? { ...building, buildRadiusTiles: reach - 4 }
            : building));
    }

    evaluate(faction, buildingType, tx, ty) {
        const { width, height } = this.buildingDefs.get(buildingType);
        const check = evaluateBuildingPlacement({
            tileMap: this.tileMap, tx, ty, width, height, friendlyBuildings: this.footprintsNear(faction, buildingType)
        });
        if (check.valid && this.isOnLine(check.footprint)) return { ...check, valid: false, reason: PLACEMENT_REASONS.OCCUPIED_BUILDING };
        return check;
    }

    /** Tracks and pipes don't block vehicles, but nothing can be built on them. */
    isOnLine({ tx, ty, width, height }) {
        const inside = (x, y) => x >= tx && y >= ty && x < tx + width && y < ty + height;
        const { tileSize } = this.tileMap;
        return FACTION_IDS.some((faction) => linesOf(this.world, faction).some((line) => {
            if (!this.rules.lines[line.kind]?.carries) return false;
            const ends = [line.from, line.to].map((id) => this.world.getEntityById(id)?.getComponent(TransformComponent));
            const points = [ends[0] && { x: ends[0].x / tileSize, y: ends[0].y / tileSize }, ...line.tiles.map(([x, y]) => ({ x: x + 0.5, y: y + 0.5 })),
                ends[1] && { x: ends[1].x / tileSize, y: ends[1].y / tileSize }].filter(Boolean);
            return points.some((point, i) => i > 0 && crosses(points[i - 1], point, inside));
        }));
    }

    planLine(faction, { kind, fromId, toId, via, manual }) {
        const rule = this.rules.lines?.[kind];
        if (!rule) return { ok: false, reason: LINE_REASONS.WRONG_END, points: [] };
        const [a, b] = [fromId, toId].map((id) => this.world.getEntityById(id));
        return planLine({
            world: this.world, tileMap: this.tileMap, kind, rule, a, b, faction, via, manual,
            length: upgradeEffects(this.match, faction, this.rules).length
        });
    }

    refuse(faction, reason) {
        this.onRefused?.(faction, BUILD_MESSAGES[reason] || reason);
        return false;
    }

    /** Take a command's event (see executeCommand). Returns whether it was carried out. */
    handleCommand({ type, playerId: faction, ...order }) {
        if (!FACTION_IDS.includes(faction)) return false;
        if (type === COMMAND_TYPES.BUILD && order.category !== "unit") return this.startBuilding(faction, order.itemId, order.category, order.buildingId);
        if (type === COMMAND_TYPES.CANCEL_BUILD) return this.cancelBuilding(faction, order.itemId, order.buildingId);
        if (type === COMMAND_TYPES.PLACE_BUILDING) return this.placeBuilding(faction, order.buildingType, order.tileX, order.tileY);
        if (type === COMMAND_TYPES.BUILD_LINE) return this.buildLine(faction, order);
        if (type === COMMAND_TYPES.UPGRADE_BUILDING) return this.upgradeFarm(faction, order.entityId);
        if (type === COMMAND_TYPES.SET_LINE) return this.setLine(faction, order);
        return false;
    }

    /** `yardId` is the headquarters that builds it and whose base pays; without it the oldest one does. */
    startBuilding(faction, itemId, category = "building", yardId = null) {
        const yards = this.yardsOf(faction);
        if (yards.length === 0) return this.refuse(faction, "no-headquarters");
        const isUpgrade = category === "upgrade";
        const option = (isUpgrade ? this.upgradeOptionsOf(faction) : this.optionsOf(faction)).find(({ id }) => id === itemId);
        if (!option) return false;
        if (!option.unlocked) {
            const names = option.missing.map((id) => this.buildingDefs.get(id)?.name || id);
            return this.refuse(faction, `Build first: ${names.join(", ")}.`);
        }
        const { queue, ready } = this.yardOf(faction);
        const { id: payer } = yards.find(({ id }) => id === yardId) ?? yards[0];
        if (this.lineOf(faction, payer).length + ready.length >= queue.maxLength) return this.refuse(faction, "queue-full");
        if (isUpgrade && queue.items.some((entry) => entry.itemId === itemId)) return false;
        const def = this.itemOf(itemId);
        return queue.enqueue({
            itemId,
            category,
            payer,
            costs: def.costs,
            buildTimeMs: this.match.instantBuild ? 1 : buildTimeMs(def)
        }).ok;
    }

    /** With `yardId` only from the line of that headquarters. */
    cancelBuilding(faction, buildingType, yardId = null) {
        const line = yardId === null ? undefined : this.lineOf(faction, yardId);
        return this.yardOf(faction).queue.cancel(this.match, buildingType, this.payFrom(faction), line).ok;
    }

    placeBuilding(faction, buildingType, tx, ty) {
        const { ready } = this.yardOf(faction);
        const index = ready.indexOf(buildingType);
        if (index < 0 || !Number.isInteger(tx) || !Number.isInteger(ty)) return false;
        const check = this.evaluate(faction, buildingType, tx, ty);
        if (!check.valid) return this.refuse(faction, check.reason);
        ready.splice(index, 1);
        const entity = this.putUp(buildingType, faction, check.footprint);
        this.progress?.start(entity);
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
        const missing = this.rules.lines?.[kind] ? this.missingForLine(faction, kind) : [];
        if (missing.length > 0) {
            return this.refuse(faction, `Build first: ${missing.map((id) => this.buildingDefs.get(id)?.name || id).join(", ")}.`);
        }
        const plan = this.planLine(faction, order);
        if (!plan.ok) return this.refuse(faction, plan.reason);
        // The base at the end the player started from pays
        const { x, y } = this.world.getEntityById(order.fromId).getComponent(TransformComponent);
        const short = atBase(this.match, faction, baseAt(this.match, faction, x, y), (stock) => {
            if (canFactionAfford(stock, faction, plan.costs)) {
                spendFactionResources(stock, faction, plan.costs);
                return null;
            }
            return Object.entries(getMissingResources(getFactionResources(stock, faction), plan.costs)).filter(([, amount]) => amount > 0)
                .map(([id, amount]) => `${Math.ceil(amount)} ${getResourceDisplayName(id).toLowerCase()}`);
        });
        if (short) return this.refuse(faction, `This line needs ${short.join(" and ")} more at this base.`);
        for (const oldPost of plan.retiredPosts || []) {
            if (oldPost.getComponent(BuildingComponent)?.blocksGround) {
                this.tileMap.clearBuildingOccupancy(oldPost.id);
            }
            oldPost.active = false;
        }
        for (const { entity, index } of plan.reusedPosts || []) {
            const postComp = entity.getComponent(LinePostComponent);
            if (postComp) {
                postComp.index = index;
                postComp.tiles = plan.tiles;
            }
        }
        for (const { index, tx, ty } of plan.posts) {
            const post = this.putUp(this.rules.lines[kind].post, faction, { tx, ty, width: 1, height: 1 });
            post.addComponent(new LinePostComponent(kind, plan.from, plan.to, index, plan.tiles));
            this.world.refreshEntity(post);
        }
        // Posts that stood already learn where the new ones went
        const line = linesOf(this.world, faction).find(({ from, to, kind: k }) => k === kind && from === plan.from && to === plan.to);
        if (line) {
            for (const post of line.posts.values()) post.getComponent(LinePostComponent).tiles = plan.tiles;
        }
        if (this.power) this.power.dirty = true;
        return true;
    }

    setLine(faction, { kind, fromId, toId, mode, stopped }) {
        const [from, to] = [Math.min(fromId, toId), Math.max(fromId, toId)];
        if (!linesOf(this.world, faction).some((line) => line.kind === kind && line.from === from && line.to === to)) return false;
        setLineOrder(this.match, faction, { kind, from, to }, { mode, stopped });
        return true;
    }

    /** A farm's next tier, paid by the base it stands in. */
    upgradeFarm(faction, entityId) {
        const entity = this.world.getEntityById(entityId);
        const farm = entity?.getComponent(FarmComponent);
        const building = entity?.getComponent(BuildingComponent);
        if (!farm || building?.faction !== faction || building.constructing) return false;
        const { x, y } = entity.getComponent(TransformComponent);
        const { ok, reason } = atBase(this.match, faction, baseAt(this.match, faction, x, y), (stock) => farm.upgrade(getFactionResources(stock, faction)));
        if (!ok) return reason === "insufficient-resources" && this.refuse(faction, "This base doesn't have the materials for that yet.");
        this.onFarmUpgraded?.(entity);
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
            const yards = activeProducers(this.entities, faction, BUILDER_TYPE);
            const { completed } = queue.update(deltaTime * 1000, this.match, yards, this.payFrom(faction));
            for (const { itemId, category } of completed) {
                if (category === "upgrade") {
                    addUpgrade(this.match, faction, itemId);
                    if (this.power) this.power.dirty = true;
                } else {
                    ready.push(itemId);
                }
                this.onReady?.(faction, itemId, category);
            }
        }
    }
}
