/**
 * Wakes the birds in the trees (M34): who walks or drives by, who shoots and
 * what explodes. Guards who see a flock look that way. The birds tell that
 * something moves there, not what or whose.
 */
import { System } from "./System.js";
import { CombatComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "./Component.js";
import { causesBirdFlush } from "./combat/soldierTactics.js";
import { STEALTH_KINDS, getStealthKind } from "./StealthSystem.js";
import { sightOf } from "../fog/RadarContacts.js";
import { SEEN_FURTHER_TILES, SHOT_REACH, STEP_REACH, createTreeBirds, disturbBirds, settleBirds } from "../game/treeBirds.js";

const STEP_MS = 250;

export class TreeBirdsSystem extends System {
    constructor(world, { match, tileMap, projectiles = null, unitDefs = null, seed = 1 }) {
        super(world);
        this.priority = 5.2; // after everybody has moved and fired
        Object.assign(this, { match, tileMap, unitDefs });
        match.treeBirds ??= createTreeBirds(seed);
        this.blasts = [];
        this.projectiles = projectiles;
        this.onImpact = ({ x, y }) => this.blasts.push({ x, y });
        projectiles?.addImpactListener?.(this.onImpact);
    }

    matchesEntity(entity) {
        return entity.hasComponent(UnitComponent) && entity.hasComponent(TransformComponent);
    }

    shiftPosition({ dx, dy }) {
        const state = this.match.treeBirds;
        state.shift = [state.shift[0] + dx, state.shift[1] + dy];
        for (const at of [...state.flocks, ...state.empty]) {
            at.x += dx;
            at.y += dy;
            if (at.toX === undefined) continue;
            at.toX += dx;
            at.toY += dy;
        }
    }

    update(deltaTime) {
        const now = this.world.simTimeMs;
        const state = this.match.treeBirds;
        const up = this.wake(this.blasts.splice(0), SHOT_REACH, now);
        const before = now - Math.round(deltaTime * 1000);
        if (Math.floor(now / STEP_MS) !== Math.floor(before / STEP_MS)) {
            settleBirds(state, now);
            const since = state.checkedAt;
            state.checkedAt = now;
            const units = [...this.entities].filter((e) => this.isOnTheGround(e)).sort((a, b) => a.id - b.id);
            up.push(...this.wake(units.filter((e) => this.hasFired(e, since)).map((e) => e.getComponent(TransformComponent)), SHOT_REACH, now));
            // At night they sleep, and only shots wake them
            if (this.world.dayNight?.getClock()?.phase !== "night") {
                up.push(...this.wake(units.filter((e) => this.walks(e, now)).map((e) => e.getComponent(TransformComponent)), STEP_REACH, now));
            }
        }
        if (up.length > 0) this.turnGuards(up);
    }

    /** Birds near these places, each block of 2 x 2 tiles asked once. */
    wake(places, reach, now) {
        const { tileSize } = this.tileMap;
        const asked = new Set();
        const up = [];
        for (const place of places) {
            const x = place.x / tileSize;
            const y = place.y / tileSize;
            const block = reach === SHOT_REACH ? `${x >> 1},${y >> 1}` : null;
            if (block && asked.has(block)) continue;
            asked.add(block);
            up.push(...disturbBirds(this.match.treeBirds, this.tileMap, { x, y, reach }, now));
        }
        return up;
    }

    isOnTheGround(entity) {
        const unit = entity.getComponent(UnitComponent);
        const movement = entity.getComponent(MovementComponent)?.movementClass;
        return entity.active && !entity.getComponent(HealthComponent)?.isDead && !(unit.embarkedInId ?? unit.inTransport)
            && movement !== "air" && movement !== "naval" && movement !== "ship";
    }

    hasFired(entity, since) {
        const shot = entity.getComponent(CombatComponent)?.lastAttackTime;
        return shot > 0 && shot > since;
    }

    /** Who stands still, or creeps and isn't found out, disturbs nobody. */
    walks(entity, now) {
        const movement = entity.getComponent(MovementComponent);
        if (!movement?.isMoving || !causesBirdFlush(entity, now)) return false;
        const creeps = movement.movementClass === "infantry" && getStealthKind(entity, this.unitDefs) === STEALTH_KINDS.INFILTRATOR;
        return !creeps || now < (this.world.stealthSystem?.revealedUntilMs.get(entity.id) ?? 0);
    }

    turnGuards(flocks) {
        const { tileSize } = this.tileMap;
        for (const entity of this.entities) {
            const movement = entity.getComponent(MovementComponent);
            if (movement?.movementClass !== "infantry" || movement.isMoving || !this.isOnTheGround(entity)) continue;
            const combat = entity.getComponent(CombatComponent);
            if (!combat || combat.target) continue;
            const at = entity.getComponent(TransformComponent);
            const sight = (sightOf(entity, tileSize) + SEEN_FURTHER_TILES) * tileSize;
            for (const flock of flocks) {
                const dx = (flock.x + 0.5) * tileSize - at.x;
                const dy = (flock.y + 0.5) * tileSize - at.y;
                if (Math.hypot(dx, dy) <= sight) at.rotation = Math.atan2(dy, dx);
            }
        }
    }

    destroy() {
        this.projectiles?.removeImpactListener?.(this.onImpact);
        super.destroy();
    }
}
