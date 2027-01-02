/**
 * Guards get tired in a match (U85). The rules are in guardFatigue.js (U20).
 *
 * Once a second every soldier and crew with a gun gets more tired on guard, or
 * rests. A unit rests when it stands at its own base or in a friendly town with
 * no order to guard; that includes the troops of computer players between two
 * attacks. Sight (`ownSightTiles`) and the first shot (CombatSystem) ask the
 * component, so day sight, night sight and hidden units all follow.
 *
 * A match without day and night has no tired guards.
 */

import { BuildingComponent, CombatComponent, CommandComponent, Component, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "./Component.js";
import { DEFAULT_TILE_SIZE } from "../map/TileMap.js";
import { System } from "./System.js";
import { sideOf } from "./combat/targeting.js";
import { EmotionComponent } from "./emotion/EmotionComponent.js";
import {
    createGuardFatigueState, getFirstShotDelayMs, getGuardSightPermille, markGuardAttacked, maybeFireFalseAlarm, stepGuardGroup
} from "./guardFatigue.js";

const STEP_MS = 1000;
/** A unit this near to a building of its base, in tiles from the middle, is at home there. */
const BASE_TILES = 7;
/** Trust from which a town lets soldiers sleep in its beds (the same as in townMedicalRest.js). */
const TOWN_TRUST = 50;
/** Only these places have beds. */
const BEDS = new Set(["hq", "barracks", "field-hospital"]);
/** Orders of somebody who keeps watch, wherever that is. */
const WATCH_ORDERS = new Set(["guard", "patrol", "scout", "escort"]);
/** A shot at nothing goes this far, in tiles. */
const FALSE_ALARM_TILES = 4;

export class GuardFatigueComponent extends Component {
    constructor(state = {}) {
        super();
        Object.assign(this, createGuardFatigueState(state));
        this.sightPermille = 1000;
        this.firstShotDelayMs = 0;
    }
}

export class GuardFatigueSystem extends System {
    /**
     * @param {object} options
     * @param {object} options.match - its towns, and whether day and night are on
     * @param {() => object|null} options.getClock - of DayNightSystem
     * @param {() => object|null} [options.getProjectiles] - ProjectileSystem, for shots at nothing
     */
    constructor(world, { match, getClock, getProjectiles = () => null, tileSize = DEFAULT_TILE_SIZE }) {
        super(world);
        this.priority = 5.1; // after feelings, when everybody has moved and fired
        this.match = match;
        this.getClock = getClock;
        this.getProjectiles = getProjectiles;
        this.tileSize = tileSize;
        world.guardFatigue = this;
    }

    matchesEntity(entity) {
        return entity.hasComponent(TransformComponent) && entity.hasComponent(CombatComponent) && entity.hasComponent(EmotionComponent)
            || BEDS.has(entity.getComponent(BuildingComponent)?.buildingType);
    }

    /** Somebody shot at this unit: in three seconds it is wide awake. */
    recordHit(entity) {
        const state = entity.getComponent?.(GuardFatigueComponent);
        if (state && state.wakeAtMs === null && !state.wideAwake) markGuardAttacked(state, this.world.simTimeMs);
    }

    update(deltaTime) {
        const now = this.world.simTimeMs;
        const before = now - Math.round(deltaTime * 1000);
        if (Math.floor(now / STEP_MS) === Math.floor(before / STEP_MS)) return;
        const clock = this.getClock();
        if (!clock || clock.mode === "day") return;
        const isNight = clock.sunlight < 0.5;

        const beds = new Map();
        const guards = new Map();
        for (const entity of [...this.entities].filter((e) => e.active && !e.destroyed).sort((a, b) => a.id - b.id)) {
            const isBed = entity.hasComponent(BuildingComponent);
            if (isBed && entity.getComponent(BuildingComponent).constructing) continue;
            const groups = isBed ? beds : guards;
            const side = sideOf(entity);
            if (!groups.has(side)) groups.set(side, []);
            groups.get(side).push(entity);
        }
        for (const [side, entities] of guards) this.stepSide(side, entities, beds.get(side) ?? [], now, isNight);
    }

    stepSide(side, entities, beds, now, isNight) {
        const groups = { resting: [], inTown: [], fighting: [], watching: [] };
        for (const entity of entities) {
            const unit = entity.getComponent(UnitComponent);
            const health = entity.getComponent(HealthComponent);
            if (health?.isDead || unit.inTransport) continue;
            let state = entity.getComponent(GuardFatigueComponent);
            if (!state) {
                state = new GuardFatigueComponent({ id: entity.id, unitClass: unit.unitClass });
                entity.addComponent(state);
            }
            const { x, y } = entity.getComponent(TransformComponent);
            state.x = x / this.tileSize;
            state.y = y / this.tileSize;
            state.rank = Math.trunc(unit.rank || 0);
            const group = this.whatItDoes(side, entity, state, beds);
            if (group) groups[group].push(state);
        }
        const step = (states, context) => stepGuardGroup(states, STEP_MS, { simTimeMs: now - STEP_MS, isNight, ...context });
        step(groups.resting, { onGuard: false, restingAtBase: true });
        step(groups.inTown, { onGuard: false, restingInTown: true });
        step(groups.fighting, { inCombat: true });
        step(groups.watching, { onGuard: true });
        for (const state of groups.watching) this.maybeShootAtNothing(state, now, isNight);
        for (const entity of entities) {
            const state = entity.getComponent(GuardFatigueComponent);
            if (!state) continue;
            state.sightPermille = getGuardSightPermille(state);
            state.firstShotDelayMs = getFirstShotDelayMs(state);
        }
    }

    /** Which of the four things a unit does, or null for one on the move, which neither tires nor rests. */
    whatItDoes(side, entity, state, beds) {
        if (entity.getComponent(CombatComponent).target) return "fighting";
        if (WATCH_ORDERS.has(entity.getComponent(CommandComponent)?.currentCommand)) return "watching";
        if (entity.getComponent(MovementComponent)?.isMoving) return null;
        const isNear = (x, y, tiles) => Math.hypot(x - state.x, y - state.y) <= tiles;
        if ((this.match?.neutralTowns ?? []).some((town) => town.trust?.[side] >= TOWN_TRUST && isNear(town.x, town.y, town.radius ?? 6))) return "inTown";
        const isHome = beds.some((bed) => {
            const at = bed.getComponent(TransformComponent);
            return isNear(at.x / this.tileSize, at.y / this.tileSize, BASE_TILES);
        });
        return isHome ? "resting" : "watching";
    }

    /** A tired recruit hears something, shoots, and gives the post away. Nobody is hurt. */
    maybeShootAtNothing(state, now, isNight) {
        const entity = this.world.getEntityById(state.id);
        const combat = entity?.getComponent(CombatComponent);
        if (!combat || combat.ammo === 0 || entity.getComponent(CommandComponent)?.stance === "hold_fire") return;
        const seed = (Math.imul(state.id, 73856093) ^ Math.imul(Math.floor(now / STEP_MS), 19349663) ^ (this.match?.seed ?? 1)) >>> 0;
        const { fired, angleDeg } = maybeFireFalseAlarm(state, { seed, simTimeMs: now, dtMs: STEP_MS, isNight });
        if (!fired) return;
        const { x, y } = entity.getComponent(TransformComponent);
        const angle = (angleDeg * Math.PI) / 180;
        const reach = FALSE_ALARM_TILES * this.tileSize;
        combat.attack(now);
        this.world.stealthSystem?.notifyEntityFired(entity);
        this.getProjectiles()?.fireAtPoint(entity, x + Math.cos(angle) * reach, y + Math.sin(angle) * reach, combat, { damageScale: 0 });
    }
}
