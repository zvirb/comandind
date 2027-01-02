/**
 * Mines that grow (EC46, Q63): a mine never moves, it digs deeper. The player pays for the next level, the crew clears
 * the rock for some minutes while the shovel works on at half speed, and then the pit has a new ring and the mine gives
 * more. A lost mine leaves its pit as deep as it was: see mineLevels.js.
 *
 * Everything that lasts lies in the pit's patch (`level`, `cramped`, `rim`) and in MobileMineComponent (`level`,
 * `deeperMs`), so saved matches carry it. Pure and deterministic.
 */

import { digPitRing, groundBesidePit, planPitRing } from "../../map/pitGrowth.js";
import { BuildingComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../Component.js";
import { ResourceNodeComponent } from "../ResourceComponents.js";
import { System } from "../System.js";
import { MobileMineComponent } from "./MobileMineSystem.js";
import { LinePostComponent } from "./NetworkLines.js";
import { depthOfPatch, loadingTileOf, mineLevels, mineYield, nextMineLevel, patchOf } from "./mineLevels.js";

export class MineDepthSystem extends System {
    /**
     * @param {World} world
     * @param {object} options
     * @param {TileMap} options.tileMap
     * @param {object[]} options.stripMines
     * @param {object} options.rules `rules.mining`
     * @param {(event: object) => void} [options.onEvent]
     * @param {(tx: number, ty: number) => void} [options.onGroundChanged]
     */
    constructor(world, { tileMap, stripMines, dieselSeeps = [], rules, onEvent = null, onGroundChanged = null }) {
        super(world);
        this.priority = 0.51; // right after the mines themselves
        this.tileMap = tileMap;
        this.stripMines = stripMines;
        this.dieselSeeps = dieselSeeps;
        this.rules = rules;
        this.onEvent = onEvent;
        this.onGroundChanged = onGroundChanged;
        world.mineDepthSystem = this;
    }

    matchesEntity(entity) {
        return Boolean(entity?.hasComponent(MobileMineComponent));
    }

    setSites(stripMines, dieselSeeps = this.dieselSeeps) {
        this.stripMines = stripMines;
        this.dieselSeeps = dieselSeeps;
    }

    siteOf(mine) {
        return this.stripMines.find(({ id }) => id === mine.stripMineId) ?? null;
    }

    /** What the next level of a mine needs, or null if there is none or the crew is at it already. */
    nextOf(entity) {
        const mine = entity?.getComponent(MobileMineComponent);
        return mine && !(mine.deeperMs > 0) && !(mine.closingMs > 0) ? nextMineLevel(mine, this.siteOf(mine), this.rules) : null;
    }

    /** The tile at the rim where a deep mine's belt ends, if nothing was put there since. */
    loadingTileOf(mine) {
        const rim = this.tileMap && loadingTileOf(mine, patchOf(this.siteOf(mine), mine), this.rules);
        return rim && this.tileMap.isPassable(rim.x, rim.y, "wheeled") ? rim : null;
    }

    /** Whether the pit still has room for a ring beside this mine. */
    hasRoom(entity) {
        const mine = entity.getComponent(MobileMineComponent);
        return this.planRing(this.siteOf(mine), mine.pocketId).ring.length > 0;
    }

    /** The crew starts on the next level. Whoever calls this has paid for it. */
    start(entity) {
        const next = this.nextOf(entity);
        if (!next) return false;
        const mine = entity.getComponent(MobileMineComponent);
        mine.deeperTotalMs = Math.max(1, next.seconds * 1000);
        mine.deeperMs = mine.deeperTotalMs;
        mine.yieldPerMinute = mineYield(mine, this.siteOf(mine), this.rules); // a full mine doesn't dig, but the panel shows it
        return true;
    }

    update(deltaTime) {
        for (const entity of this.entities) {
            const mine = entity.getComponent(MobileMineComponent);
            if (!(mine.deeperMs > 0) || !mine.unpacked || !entity.active || entity.getComponent(HealthComponent)?.isDead) continue;
            mine.deeperMs = Math.max(0, mine.deeperMs - deltaTime * 1000);
            if (mine.deeperMs < 1e-6) this.finish(entity, mine);
        }
    }

    finish(entity, mine) {
        mine.deeperMs = 0;
        const site = this.siteOf(mine);
        const patch = patchOf(site, mine);
        if (!patch) return;
        mine.level++;
        mine.storeCapacity = mineLevels(this.rules)[mine.level - 1].store ?? mine.storeCapacity;
        if (mine.state === "full") mine.state = "unpacked";
        if (mine.level > depthOfPatch(patch)) {
            patch.level = mine.level;
            site.level = Math.max(site.level ?? 1, mine.level);
            if (!this.widen(site, patch)) patch.cramped = [...(patch.cramped ?? []), mine.level];
        }
        mine.yieldPerMinute = mineYield(mine, site, this.rules);
        this.onEvent?.({ type: "mobile-mine:deeper", entityId: entity.id, level: mine.level, resourceType: mine.resourceType });
    }

    planRing(site, pocketId) {
        if (!this.tileMap || !site?.pitTiles?.length) return { ring: [], lowered: [] };
        const { tileSize } = this.tileMap;
        const taken = new Set();
        for (const entity of this.world.entities) {
            if (!entity.active || !(entity.hasComponent(BuildingComponent) || entity.hasComponent(ResourceNodeComponent) || entity.hasComponent(LinePostComponent))) continue;
            const { x, y } = entity.getComponent(TransformComponent);
            taken.add(`${Math.floor(x / tileSize)},${Math.floor(y / tileSize)}`);
        }
        for (const seep of this.dieselSeeps) taken.add(`${seep.x},${seep.y}`);
        return planPitRing(this.tileMap, site, pocketId, { sites: this.stripMines, isTaken: (x, y) => taken.has(`${x},${y}`) });
    }

    /** @returns {boolean} whether there was room for a ring */
    widen(site, patch) {
        const plan = this.planRing(site, patch.id);
        if (plan.ring.length > 0) {
            digPitRing(this.tileMap, site, plan);
            this.clearRing(site, plan.ring);
            for (const { x, y } of [...plan.ring, ...plan.lowered]) this.onGroundChanged?.(x, y);
        }
        // The belts end outside the pit, also those of the other patches
        if (this.tileMap) {
            for (const pocket of site.seamPockets) {
                if (depthOfPatch(pocket) < (this.rules.beltLevel ?? 3)) continue;
                const { x, y } = pocket.tiles[0];
                pocket.rim = groundBesidePit(this.tileMap, site, x, y);
            }
        }
        return plan.ring.length > 0;
    }

    /** Whoever stands on the new ring gets out onto the ground beside it, since it is a step without a way up. */
    clearRing(site, ring) {
        const { tileSize } = this.tileMap;
        const dug = new Set(ring.map(({ x, y }) => `${x},${y}`));
        for (const entity of this.world.getEntitiesWith(TransformComponent, UnitComponent)) {
            const at = entity.getComponent(TransformComponent);
            const [tx, ty] = [at.x / tileSize, at.y / tileSize];
            if (!dug.has(`${Math.floor(tx)},${Math.floor(ty)}`) || !entity.hasComponent(MovementComponent)) continue;
            if (entity.getComponent(MovementComponent).movementClass === "air") continue;
            const ground = groundBesidePit(this.tileMap, site, tx - 0.5, ty - 0.5);
            if (!ground) continue;
            at.x = (ground.x + 0.5) * tileSize;
            at.y = (ground.y + 0.5) * tileSize;
        }
    }
}
