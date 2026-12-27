/**
 * Single animals for the herds that walk about in a match (EC14), drawn with
 * the same strokes as the groups in farmResources.js. They look to the right;
 * the game mirrors them to look left.
 */

import { WILD_COLORS, drawCow, drawHen, drawHerdAnimal, drawPig, drawSheep } from "./farmResources.js";

export const LIVESTOCK_SIZE = 96;

/** Size of the drawing on the 96 px canvas, which the game shows at half size. */
const wild = (colors) => ({ scale: 3.4, draw: (ctx, phase) => drawHerdAnimal(ctx, 0, 0, colors, phase) });
const ANIMALS = {
    deer: wild(WILD_COLORS.temperate),
    gazelle: wild(WILD_COLORS.desert),
    reindeer: wild(WILD_COLORS.winter),
    sheep: { scale: 3.2, draw: (ctx, phase) => drawSheep(ctx, 0, 0, phase) },
    pig: { scale: 3, draw: (ctx, phase) => drawPig(ctx, 0, 0, phase) },
    hen: { scale: 3, draw: (ctx, phase) => drawHen(ctx, 0, 0, phase) },
    cow: { scale: 3.5, draw: (ctx, phase) => drawCow(ctx, 0, 0, phase, false) }
};

export function drawAnimal(ctx, { animation, frame = 0 }) {
    const [species, action] = animation.split("-");
    const { scale, draw } = ANIMALS[species];
    const isWild = species in { deer: 1, gazelle: 1, reindeer: 1 };
    const walking = action === "walk";
    // Wild ones graze in phase 0 and stride in 1 and 2; the others graze in 1
    const phase = isWild ? (walking ? 1 + frame : (frame === 0 ? 0 : 1)) : (walking ? 0 : 1 - frame);
    ctx.save();
    ctx.translate(48, 52 - (walking ? frame * 2.5 : 0));
    ctx.scale(scale, scale);
    draw(ctx, phase);
    ctx.restore();
}
