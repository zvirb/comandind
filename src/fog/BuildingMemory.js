/**
 * Other sides' buildings as the player last saw them (FW03). A building stays on the battlefield and on the maps the way
 * it looked when it went out of sight, also when it has changed or is gone since, until somebody looks there again. One
 * that nobody has seen yet doesn't show. This is the player's own memory: the match never reads it.
 */

import { BuildingComponent, SpriteComponent, TransformComponent, UnitComponent } from "../ecs/Component.js";
import { RubbleComponent } from "../ecs/combat/BuildingDamageSystem.js";
import { sideOf } from "../ecs/combat/targeting.js";

/** What `BuildingLookSystem` draws a building from, apart from its work, which stops in the memory. */
const LOOK = ["buildingType", "constructing", "constructionProgress", "damageState", "powered", "lit", "setpieceAnimation", "coastFacing", "coastalFacing", "footprintWidth", "footprintHeight"];

/** The same building as the one remembered, and not another one, or one that somebody took over unseen. */
const isStill = (building, seen) => building?.buildingType === seen.type && (building.playerId ?? building.faction) === seen.side;

export class BuildingMemory {
    /**
     * @param {object} options
     * @param {() => number} options.getTileSize
     * @param {(tx: number, ty: number) => boolean} options.isTileSeen - whether the player sees a tile now
     */
    constructor({ getTileSize, isTileSeen }) {
        Object.assign(this, { getTileSize, isTileSeen });
        this.buildings = new Map(); // entity id -> what was seen of it
        this.rubble = new Set(); // ids of heaps that somebody has seen
        this.ours = new Set(); // ids of the buildings of the player and allies at the last look
    }

    /** Take in what is in sight now, and forget what turns out to be gone. */
    look({ world, isOurs, shows }) {
        for (const seen of this.buildings.values()) seen.inSight = false;
        const ours = new Set();
        const rubble = new Set();
        for (const entity of world.entities) {
            if (!entity.active || entity.destroyed) continue;
            const heap = entity.getComponent(RubbleComponent);
            if (heap) {
                if (this.showsRubble(entity, heap)) rubble.add(entity.id);
                continue;
            }
            const building = entity.getComponent(BuildingComponent);
            if (!building || entity.hasComponent(UnitComponent)) continue;
            if (isOurs(entity)) {
                ours.add(entity.id);
                this.buildings.delete(entity.id);
            } else if (shows(entity)) {
                this.buildings.set(entity.id, this._picture(entity, building, true));
            } else if (this.ours.has(entity.id)) {
                this.buildings.set(entity.id, this._picture(entity, building, false)); // taken over, or a pact that ended
            }
        }
        Object.assign(this, { ours, rubble });
        for (const seen of this.gone(world)) {
            if (this._isPlaceSeen(seen)) this.buildings.delete(seen.id);
        }
    }

    _picture(entity, building, inSight) {
        const { x, y, rotation } = entity.getComponent(TransformComponent);
        const sprite = entity.getComponent(SpriteComponent);
        return {
            id: entity.id,
            x,
            y,
            width: building.footprintWidth || 0,
            height: building.footprintHeight || 0,
            type: building.buildingType,
            faction: building.faction,
            art: building.formerFaction || building.faction,
            side: building.playerId ?? building.faction,
            isOwned: Boolean(sideOf(entity)),
            colorIndex: Number.isInteger(building.colorIndex) ? building.colorIndex : null,
            isHeadquarters: building.isHeadquarters ?? building.buildingType === "hq",
            isWall: Boolean(building.isWall),
            heading: sprite?.heading ?? rotation ?? 0,
            look: Object.fromEntries(LOOK.filter((key) => building[key] !== undefined).map((key) => [key, building[key]])),
            inSight
        };
    }

    _isPlaceSeen({ x, y, width, height }) {
        const tileSize = this.getTileSize();
        const tile = (at) => Math.floor(at / tileSize);
        for (let ty = tile(y - height / 2); ty <= tile(y + Math.max(0, height / 2 - 1)); ty++) {
            for (let tx = tile(x - width / 2); tx <= tile(x + Math.max(0, width / 2 - 1)); tx++) {
                if (this.isTileSeen(tx, ty)) return true;
            }
        }
        return false;
    }

    /** What the player knows of a building out of sight, in the fields of a BuildingComponent, or null for nothing. */
    lookOf(entity) {
        const seen = this.buildings.get(entity.id);
        return seen && isStill(entity.getComponent(BuildingComponent), seen) ? seen.look : null;
    }

    /** A heap shows once somebody has seen it. Until then the building that stood there does. */
    showsRubble(entity, { footprintWidth = 0, footprintHeight = 0 }) {
        if (this.rubble.has(entity.id)) return true;
        const { x, y } = entity.getComponent(TransformComponent);
        return this._isPlaceSeen({ x, y, width: footprintWidth, height: footprintHeight });
    }

    /** Every building that the player remembers and doesn't see now. */
    outOfSight() {
        return [...this.buildings.values()].filter((seen) => !seen.inSight);
    }

    /** Those of them that no longer stand there, which the player can't know yet. */
    gone(world) {
        return this.outOfSight().filter((seen) => {
            const entity = world.getEntityById(seen.id);
            return !entity?.active || entity.destroyed || entity.hasComponent(UnitComponent)
                || !isStill(entity.getComponent(BuildingComponent), seen);
        });
    }

    /** The map grew: everything on it has moved, see growMap. */
    shiftPosition({ x = 0, y = 0 } = {}) {
        for (const seen of this.buildings.values()) {
            seen.x += x;
            seen.y += y;
        }
    }

    toJSON() {
        return { buildings: [...this.buildings.values()], rubble: [...this.rubble] };
    }

    restore({ buildings = [], rubble = [] } = {}) {
        this.buildings = new Map(buildings.map((seen) => [seen.id, { ...seen, inSight: false }]));
        this.rubble = new Set(rubble);
        this.ours = new Set();
    }
}
