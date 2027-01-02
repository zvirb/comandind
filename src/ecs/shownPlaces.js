/**
 * Where things are drawn while the next step is being worked out (P12).
 *
 * As a rule a thing is drawn on its way between its places of the last two steps, which its TransformComponent
 * holds. A step that is spread over several pictures changes those places halfway, so the places of the last
 * finished step are kept here until the next one is due. Only drawing reads them: the match never does.
 */
const kept = new WeakMap(); // TransformComponent -> { fx, fy, fRotation, prevFx, prevFy, prevFRotation, round }
let round = 0;
let isKeeping = false;

const copy = (place, transform) => {
    place.fx = transform.fx;
    place.fy = transform.fy;
    place.fRotation = transform.fRotation;
    place.prevFx = transform.prevFx;
    place.prevFy = transform.prevFy;
    place.prevFRotation = transform.prevFRotation;
    place.round = round;
    return place;
};

/** Draw everything where it is now until the next call of this or of `drawLivePlaces`. */
export function keepShownPlaces(transforms) {
    round++;
    isKeeping = true;
    for (const transform of transforms) kept.set(transform, copy(kept.get(transform) ?? {}, transform));
}

/** Draw everything from its component again. */
export function drawLivePlaces() {
    isKeeping = false;
}

/** The places to draw `transform` between: the kept ones, or its own if it came after they were kept. */
export function placesToDraw(transform) {
    if (!isKeeping) return transform;
    const place = kept.get(transform);
    return place?.round === round ? place : transform;
}

/** The map grew on its north or west side: what is kept moves along. */
export function shiftShownPlace(transform, fx, fy) {
    const place = kept.get(transform);
    if (!place) return;
    place.fx += fx;
    place.prevFx += fx;
    place.fy += fy;
    place.prevFy += fy;
}
