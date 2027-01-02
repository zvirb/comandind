/**
 * Gives a running mission the same orders as a player's clicks. The mission tests
 * use it without drawing, and `check-mission.mjs` in a real browser.
 */

import { COMMAND_TYPES } from "../../src/core/CommandSystem.js";
import { BuildingComponent, HealthComponent, TransformComponent, UnitComponent } from "../../src/ecs/index.js";
import { ResourceNodeComponent } from "../../src/ecs/ResourceComponents.js";
import { getFactionResources } from "../../src/game/matchState.js";

const STEP = 1 / 15;

export class MissionHands {
    /** @param {GameScene} scene a mission that runs; with `watchEnd` the match stays on when it is won or lost */
    constructor(scene, { watchEnd = true } = {}) {
        this.scene = scene;
        this.seconds = 0;
        this.said = [];
        this.ended = null;
        const notice = scene.missionRuntime.onMessage;
        scene.missionRuntime.onMessage = (message) => {
            this.said.push({ at: this.seconds, ...message });
            notice?.(message);
        };
        const endMatch = scene.endMatch.bind(scene);
        scene.endMatch = (outcome, details) => {
            this.ended ??= { outcome, ...details };
            if (watchEnd) scene.ending = true;
            else endMatch(outcome, details);
        };
    }

    get runtime() {
        return this.scene.missionRuntime;
    }

    get base() {
        return this.scene.base;
    }

    get stock() {
        return getFactionResources(this.scene.match, this.scene.playerId);
    }

    goal(id) {
        return this.runtime.getGoals().find((goal) => goal.id === id);
    }

    isOpen(id) {
        const goal = this.goal(id);
        return !goal.hidden && !goal.done && !goal.failed;
    }

    order(type, payload) {
        this.scene.commandSystem.enqueue(type, payload, { playerId: this.scene.playerId });
    }

    things(Kind, type = null, owner = this.scene.playerId) {
        return [...this.scene.world.entities].filter((entity) => {
            const what = entity.active && !entity.destroyed && entity.getComponent(Kind);
            return what && (what.playerId ?? what.faction) === owner && (!type || (what.unitType ?? what.buildingType) === type);
        });
    }

    units(type = null, owner) {
        return this.things(UnitComponent, type, owner);
    }

    buildings(type = null) {
        return this.things(BuildingComponent, type);
    }

    standing(type) {
        return this.buildings(type).filter((entity) => !entity.getComponent(BuildingComponent).constructing);
    }

    /** Whether a building of this type stands on the tile. */
    hasOn(type, tx, ty) {
        const id = this.scene.tileMap.getBuildingAt(tx, ty);
        return id > 0 && this.buildings(type).some((entity) => entity.id === id);
    }

    placeOf(entity) {
        const { x, y } = entity.getComponent(TransformComponent);
        return { tx: x / 48 - 0.5, ty: y / 48 - 0.5 };
    }

    /** How many crystals grow within so many tiles. */
    crystalsNear(tx, ty, tiles) {
        return [...this.scene.world.entities].filter((entity) => {
            const node = entity.active && entity.getComponent(ResourceNodeComponent);
            if (node?.resourceType !== "crystal" || !(node.currentAmount > 0)) return false;
            const at = this.placeOf(entity);
            return Math.hypot(at.tx - tx, at.ty - ty) <= tiles;
        }).length;
    }

    isWorn(entity) {
        const { currentHealth, maxHealth } = entity.getComponent(HealthComponent);
        return currentHealth < maxHealth * 0.8;
    }

    send(kind, entities, tx, ty) {
        if (entities.length === 0) return;
        this.order(kind === "attack" ? COMMAND_TYPES.ATTACK : COMMAND_TYPES.MOVE, {
            entityIds: entities.map(({ id }) => id), x: (tx + 0.5) * 48, y: (ty + 0.5) * 48
        });
    }

    /** Everybody near a raid goes there, and stays there when it is over. */
    chase(fighters, { accept = () => true, sides = ["player2"] } = {}) {
        const raiders = sides.flatMap((side) => this.units(null, side)).map((unit) => this.placeOf(unit)).filter(accept);
        for (const fighter of fighters) {
            const at = this.placeOf(fighter);
            const near = raiders
                .map((place) => ({ ...place, away: Math.hypot(place.tx - at.tx, place.ty - at.ty) }))
                .filter(({ away }) => away < 22)
                .sort((a, b) => a.away - b.away)[0];
            if (near && near.away > 4) this.send("attack", [fighter], Math.round(near.tx), Math.round(near.ty));
        }
    }

    deploy(entity) {
        this.order(COMMAND_TYPES.DEPLOY, { entityIds: [entity.id], deployed: true });
    }

    /** Pick the mobile mine and press the button of a resource: it drives to the nearest free seam and unpacks. */
    mine(resource) {
        const mine = this.units("mobile-mine").find((unit) => !this.sent?.has(unit.id));
        if (!mine) return false;
        this.scene.selectionSystem.selectOnly([mine]);
        this.scene.orderMineResource(resource);
        (this.sent ??= new Set()).add(mine.id);
        return true;
    }

    train(type) {
        this.order(COMMAND_TYPES.BUILD, { itemId: type, category: "unit" });
    }

    /** Order a building, and put it on the tile (its top left corner) once it is ready. True when it was placed. */
    build(type, tx, ty, yardId = undefined) {
        const yard = this.base.yardOf(this.scene.playerId);
        const from = yardId === undefined ? {} : { buildingId: yardId }; // the headquarters that builds it, where there are two
        if (yard.ready.includes(type)) {
            this.lastCheck = this.base.evaluate(this.scene.playerId, type, tx, ty, yardId);
            this.order(COMMAND_TYPES.PLACE_BUILDING, { buildingType: type, tileX: tx, tileY: ty, x: tx * 48, y: ty * 48, ...from });
            return this.lastCheck.valid !== false;
        }
        if (yard.ready.length === 0 && yard.queue.items?.length !== 0 && yard.queue.entries?.length) return false;
        if (!this.asked || this.seconds - this.asked.at > 25 || this.asked.type !== type) {
            this.asked = { type, at: this.seconds };
            this.order(COMMAND_TYPES.BUILD, { itemId: type, category: "building", ...from });
        }
        return false;
    }

    /** Play on for so long, or until the match or `until()` ends it; `play` is called once a second. */
    run(seconds, { play = null, until = null } = {}) {
        for (let second = 0; second < seconds && !this.ended; second++) {
            play?.(this);
            for (let i = 0; i < 15 && !this.ended; i++) this.scene.update(STEP);
            this.seconds++;
            if (until?.(this)) return true;
        }
        return Boolean(this.ended);
    }

    leave() {
        if (this.scene.world) this.scene.exit();
    }
}
