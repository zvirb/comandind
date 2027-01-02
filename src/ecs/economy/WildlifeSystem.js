import { System } from "../System.js";
import { CombatComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../Component.js";
import { AnimalComponent } from "../ResourceComponents.js";
import { OilFireComponent } from "../combat/OilFireSystem.js";
import { populateWildlife, stepWildlife, WILDLIFE_STEP } from "../../game/wildlife.js";

const cell = (tile) => Math.floor(tile / 8);

/** Wildlife never enters the selectable unit pool or competes for farm slots. */
export class WildlifeSystem extends System {
    constructor(world, match, map, options) {
        super(world);
        this.map = map;
        this.match = match;
        if (options) match.wildlife ??= populateWildlife(map, options);
    }

    matchesEntity(entity) {
        return entity.hasComponent(TransformComponent) && (entity.hasComponent(UnitComponent)
            || entity.hasComponent(AnimalComponent) || entity.hasComponent(OilFireComponent));
    }

    update(dt) {
        const state = this.match.wildlife;
        if (!state?.animals.length) return;
        state.elapsed += dt;
        if (state.elapsed < WILDLIFE_STEP) return;
        super.update(dt);
        const cells = new Map();
        for (const entity of this.entities) {
            if (!entity.active) continue;
            const health = entity.getComponent(HealthComponent);
            const fire = entity.hasComponent(OilFireComponent);
            if (!fire && (!health || health.isDead)) continue;
            const movement = entity.getComponent(MovementComponent)?.movementClass;
            if (movement === "air") continue;
            const position = entity.getComponent(TransformComponent);
            const x = position.x / this.map.tileSize, y = position.y / this.map.tileSize;
            const key = cell(y) * 4096 + cell(x);
            if (!cells.has(key)) cells.set(key, []);
            const shot = entity.getComponent(CombatComponent)?.lastAttackTime;
            cells.get(key).push({ x, y, health, prey: entity.hasComponent(AnimalComponent),
                soldier: movement === "infantry", engine: movement && movement !== "infantry",
                loud: fire || (shot > 0 && this.world.simTimeMs - shot < 2500) });
        }
        function* nearby(a) {
            for (let y = cell(a.y) - 1; y <= cell(a.y) + 1; y++) {
                for (let x = cell(a.x) - 1; x <= cell(a.x) + 1; x++) {
                    const entries = cells.get(y * 4096 + x);
                    if (entries) yield* entries;
                }
            }
        }
        const phase = this.world.dayNight?.getClock()?.phase;
        while (state.elapsed >= WILDLIFE_STEP) {
            state.elapsed -= WILDLIFE_STEP;
            stepWildlife(state, this.map, nearby, phase === "night" || phase === "dusk");
        }
    }
}
