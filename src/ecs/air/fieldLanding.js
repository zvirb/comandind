/**
 * Where a helicopter with a job of AirLiftSystem is: on the ground, or low over
 * it. Kept apart from the system without imports, because weapons ask too.
 */

/** Phases of `TransportComponent.lift`. */
export const LIFT_PHASES = Object.freeze({
    FLY: "fly", // on the way
    SINK: "sink", // coming down
    GROUND: "ground", // landed: soldiers get in or out
    HANG: "hang" // low over the ground: the hook goes on or off a vehicle
});

const LOW_PX = 46;

const phaseOf = (entity) => entity?.getComponent?.("TransportComponent")?.lift?.phase ?? null;

/** Whether it has landed somewhere that is no airfield. */
export const isLandedInField = (entity) => phaseOf(entity) === LIFT_PHASES.GROUND;

/** The height it is on its way to, in px, or null while it just flies. */
export function liftJobHeight(entity) {
    const phase = phaseOf(entity);
    if (phase === LIFT_PHASES.SINK || phase === LIFT_PHASES.GROUND) return 0;
    return phase === LIFT_PHASES.HANG ? LOW_PX : null;
}
