/**
 * Works out the points of a match with a set end (GM35) from what stands and falls in the world. The rules and the
 * clock are in game/setEnd.js. Without `match.setEnd` it does nothing.
 */
import { NEUTRAL_FACTION } from "../data/gameData.js";
import { areSidesAllied } from "../game/alliances.js";
import { CIVILIAN_SIDE_ID } from "../game/civilianSide.js";
import { sidesOfMatch } from "../game/players.js";
import { DEFAULT_SET_END_RULES, noteAlliances, pointsTable, recordEnemyLoss, stepSetEnd } from "../game/setEnd.js";
import { isSideOut } from "../game/winConditions.js";
import { BuildingComponent, HealthComponent, TransformComponent, UnitComponent } from "./Component.js";
import { System } from "./System.js";
import { sideOf } from "./combat/targeting.js";
import { isConstructionYardEntity } from "./deploy/McvDeploySystem.js";
import { LinePostComponent } from "./economy/NetworkLines.js";

/** World steps between two looks at the points: one second. */
const LOOK_STEPS = 15;

const costOf = (owner, defs) => {
    const costs = defs?.get?.(owner.unitType ?? owner.buildingType)?.costs;
    const total = Object.values(costs ?? {}).reduce((sum, amount) => sum + (Number(amount) || 0), 0);
    return total || Number(owner.cost) || 100;
};

export class SetEndSystem extends System {
    constructor(world, { match, tileSize = 48, buildingDefs = null, unitDefs = null, rules = null, onNews = null }) {
        super(world);
        this.requiredComponents = [HealthComponent];
        this.priority = 1000; // after all that shoots, before the dead are taken away
        Object.assign(this, { match, tileSize, buildingDefs, unitDefs, onNews, rules: rules ?? DEFAULT_SET_END_RULES });
    }

    sides() {
        return sidesOfMatch(this.match)
            .filter((side) => side !== CIVILIAN_SIDE_ID && side !== NEUTRAL_FACTION && !isSideOut(this.match, side));
    }

    /** Add what was destroyed in this step to the side that did it. */
    countLosses() {
        const { counted } = this.match.setEnd;
        const lying = [];
        for (const entity of this.entities) {
            const health = entity.getComponent(HealthComponent);
            if (!health?.isDead) continue;
            lying.push(entity.id);
            if (counted.includes(entity.id)) continue;
            const unit = entity.getComponent(UnitComponent);
            const owner = unit ?? entity.getComponent(BuildingComponent);
            const side = sideOf(entity);
            if (!owner || !side || side === CIVILIAN_SIDE_ID || !health.killedBy || areSidesAllied(this.match, side, health.killedBy)) continue;
            recordEnemyLoss(this.match, health.killedBy, costOf(owner, unit ? this.unitDefs : this.buildingDefs));
        }
        this.match.setEnd.counted = lying;
    }

    /**
     * The ground each side holds, in blocks of tiles: a block is held by the side with the most buildings in it.
     * Walls and the posts of lines hold nothing. A headquarters is worth some blocks more.
     */
    land() {
        const size = this.rules.landBlockTiles * this.tileSize;
        const blocks = new Map();
        const land = {};
        for (const entity of this.entities) {
            const building = entity.getComponent(BuildingComponent);
            const at = entity.getComponent(TransformComponent);
            if (!building || !at || building.constructing || building.buried || !entity.active || entity.getComponent(HealthComponent).isDead) continue;
            if (building.isWall || this.buildingDefs?.get?.(building.buildingType)?.isWall || entity.hasComponent(LinePostComponent)) continue;
            const side = sideOf(entity);
            if (!side) continue;
            const key = `${Math.floor(at.x / size)},${Math.floor(at.y / size)}`;
            if (!blocks.has(key)) blocks.set(key, {});
            const block = blocks.get(key);
            block[side] = (block[side] ?? 0) + 1;
            if (isConstructionYardEntity(entity, this.buildingDefs)) land[side] = (land[side] ?? 0) + this.rules.headquartersLand;
        }
        for (const block of blocks.values()) {
            const most = Math.max(...Object.values(block));
            const holders = Object.keys(block).filter((side) => block[side] === most);
            if (holders.length === 1) land[holders[0]] = (land[holders[0]] ?? 0) + 1;
        }
        return land;
    }

    update() {
        if (!this.match?.setEnd || this.match.setEnd.winners) return;
        this.countLosses();
        if (this.match.setEnd.table.length > 0 && this.world.tick % LOOK_STEPS !== 0) return;
        const now = this.world.simTimeMs;
        const sides = this.sides();
        noteAlliances(this.match, sides, now);
        const news = stepSetEnd(this.match, pointsTable(this.match, sides, this.land(), now, this.rules), now, this.rules);
        for (const item of news) this.onNews?.(item);
    }
}
