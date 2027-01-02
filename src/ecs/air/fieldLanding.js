/**
 * Where a helicopter with a job of AirLiftSystem is: on the ground, or low over
 * it. Kept apart from the system without imports, because weapons ask too.
 */

/** Phases of `TransportComponent.lift`. */
export const LIFT_PHASES = Object.freeze({
    FLY: "fly", // on the way
    SINK: "sink", // coming down
    GROUND: "ground", // landed: soldiers get in or out
    START: "start", // the rotors turn faster, and it leaves the ground (U83)
    HANG: "hang" // low over the ground: the hook goes on or off a vehicle
});

/** `TransportComponent.lift.job` of a landing with crates or a mechanic, which PadWorkSystem flies (U38). */
export const PAD_LANDING = "pad-work";

/** The order to land and stay there (U83). */
export const LAND_COMMAND = "land";

/** Helicopters land anywhere. Planes need a runway, and an airship a mast. */
export const canLand = (entity) => Boolean(entity?.getComponent?.("TransportComponent")) && !entity.getComponent("AircraftComponent")
    && entity.getComponent("MovementComponent")?.movementClass === "air" && !entity.getComponent("UnitComponent")?.isAirship;

const LOW_PX = 46;

const phaseOf = (entity) => {
    const transport = entity?.getComponent?.("TransportComponent");
    return transport?.landed ? LIFT_PHASES.GROUND : transport?.lift?.phase ?? null;
};

/** Whether it has landed somewhere that is no airfield. */
export const isLandedInField = (entity) => phaseOf(entity) === LIFT_PHASES.GROUND;

/** The height it is on its way to, in px, or null while it just flies. */
export function liftJobHeight(entity) {
    const phase = phaseOf(entity);
    if (phase === LIFT_PHASES.SINK || phase === LIFT_PHASES.GROUND) return 0;
    return phase === LIFT_PHASES.HANG ? LOW_PX : null;
}
