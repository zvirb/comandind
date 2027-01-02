/**
 * A few steps that a unit takes for its team (U53 and the behaviours after it), and a pace for a while. Its order, its
 * target and the place that it guards stay as they are: `UnitComponent.teamStep` only keeps the systems that drive
 * units from stopping or sending it elsewhere on the way, which takes some seconds at most.
 */

import { AIComponent, MovementComponent, TransformComponent, UnitComponent } from "../Component.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";

/** Nobody is on a step for longer than this. */
export const STEP_MS = 8000;
/** This near to the place, in tiles, it is there. */
const THERE_TILES = 0.2;

const at = (entity) => entity.getComponent(TransformComponent);

export const isStepping = (entity) => Boolean(entity?.getComponent(UnitComponent)?.teamStep);

/** Send somebody a few steps aside. It shoots on the way if it can. */
export function stepTo(entity, { x, y }, now) {
    const unit = entity.getComponent(UnitComponent);
    unit.teamStep = { x, y, untilMs: now + STEP_MS };
    unit.outOfReachReaction = null; // it would bring it back to the old place
    entity.getComponent(MovementComponent).setTarget(x, y);
    entity.getComponent(AIComponent)?.setPost({ x, y }); // or it would go back at once
}

/** Whether it is still on the way. Whoever is there, or takes too long, is done, unless it is to stay there and not to run after an enemy. */
export function keepStepping(entity, now, tileSize = DEFAULT_TILE_SIZE, stays = false) {
    const unit = entity.getComponent(UnitComponent);
    if (!unit.teamStep) return false;
    const { x, y, untilMs } = unit.teamStep;
    const here = at(entity);
    const movement = entity.getComponent(MovementComponent);
    const isThere = (here.x - x) ** 2 + (here.y - y) ** 2 <= (THERE_TILES * tileSize) ** 2;
    if (!isThere && now < untilMs) {
        if (!movement.isMoving) movement.setTarget(x, y); // somebody stood in the way
        return true;
    }
    if (stays) {
        if (movement.isMoving) movement.stop();
        unit.teamStep.untilMs = now + STEP_MS;
    } else endStep(entity);
    return false;
}

export function endStep(entity) {
    const unit = entity.getComponent(UnitComponent);
    if (!unit?.teamStep) return;
    unit.teamStep = null;
    entity.getComponent(MovementComponent)?.stop();
}

/** Places at least `least` pixels apart, each as near as possible to where it was. */
export function spreadOut(places, least) {
    const spots = places.map(({ x, y }) => ({ x, y }));
    for (let round = 0; round < 6; round++) {
        for (let i = 0; i < spots.length; i++) {
            for (let j = i + 1; j < spots.length; j++) {
                let [dx, dy] = [spots[j].x - spots[i].x, spots[j].y - spots[i].y];
                let far = Math.sqrt(dx * dx + dy * dy);
                if (far >= least) continue;
                if (far < 1) [dx, dy, far] = [1, (i + j) % 2 ? 1 : -1, Math.SQRT2];
                const push = (least - Math.min(far, least)) / 2 / far;
                spots[i] = { x: spots[i].x - dx * push, y: spots[i].y - dy * push };
                spots[j] = { x: spots[j].x + dx * push, y: spots[j].y + dy * push };
            }
        }
    }
    return spots;
}
