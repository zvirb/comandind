/**
 * How small plants look where something drove over them (M25): flowers, grass
 * and ferns lie flat, pointing the way it went. It is only looks.
 */
import { multiplyTint } from "../game/dayNight.js";
import { tileRandom } from "./terrainVariety.js";

/** Small plants that bend under any vehicle, with the colour of the petals they lose. Stones, wood, moss and leaves stay as they are. */
const PETALS = {
    tuft: null,
    tallgrass: null,
    mushrooms: null,
    succulent: null,
    ferns: null,
    reeds: null,
    daisies: 0xc9c6b6,
    buttercups: 0xbf9f3a,
    poppies: 0xa03a30,
    blooms: 0xb0627f,
    heather: 0x85608f
};
/** Bushes only break under something heavy. */
const BUSHES = new Set(["bush", "scrub", "shrub", "mangrove"]);

/** How far from the middle of its way a vehicle still reaches a plant, in tiles. */
const HALF_WIDTH = 0.45;
/** A flat plant seen from above: a little shorter, wider and darker than a standing one. */
const FLAT = { length: 0.9, width: 1.15, tint: 0xa9a892 };
const TILT = 0.5; // radians that plants differ in direction

/** `plant` as it lies under what passed tile `tx, ty`, or null where nothing grows. `pressed` comes from `getPressedPlants`. */
export function pressPlant(plant, pressed, tx, ty) {
    if (!pressed) return plant;
    const bush = BUSHES.has(plant.animation);
    if (!bush && !(plant.animation in PETALS)) return plant;
    if (bush && !pressed.hard) return plant;
    if (pressed.bare) return null;
    if (!pressed.flat) return plant;
    const { direction } = pressed;
    const aside = (plant.x - tx - 0.5) * Math.sin(direction) - (plant.y - ty - 0.5) * Math.cos(direction);
    if (Math.abs(aside) > HALF_WIDTH) return plant;
    return {
        ...plant,
        // A picture of a plant grows upwards, so a quarter turn points it to the right, which is direction 0
        rotation: direction + Math.PI / 2 + (tileRandom(tx, ty, 90) - 0.5) * TILT,
        stretch: FLAT,
        tint: multiplyTint(plant.tint, FLAT.tint),
        petals: petalsOf(plant, tx, ty)
    };
}

/** A few petals around a crushed flower, as `{ x, y, rotation, tint }` in tiles. */
function petalsOf(plant, tx, ty) {
    const tint = PETALS[plant.animation];
    if (!tint) return [];
    return Array.from({ length: 4 + Math.floor(tileRandom(tx, ty, 91) * 4) }, (_, i) => ({
        x: plant.x + (tileRandom(tx, ty, 92 + i * 3) - 0.5) * 0.8,
        y: plant.y + (tileRandom(tx, ty, 93 + i * 3) - 0.5) * 0.6,
        rotation: tileRandom(tx, ty, 94 + i * 3) * Math.PI,
        tint
    }));
}
