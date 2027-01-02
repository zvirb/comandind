/**
 * Where a computer player's first power plant goes (AI61). The refinery stands by its crystals and the factory wants
 * much room, so a plant at the nearest free spot left one of them in the dark for good: nothing brought power there later,
 * and without a factory there are no mines to pay for a second plant. So both get their places planned first.
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

import { STREET_TILES } from "../../ecs/building/streets.js";
import { distanceToBuilding } from "../../ecs/economy/PowerNetwork.js";

/** What it costs to leave the refinery, or every place for the factory, in the dark: more than any detour. */
const DARK_COST = 100;
/** The best places for a factory that are looked at. */
const FACTORY_PLACES = 80;
/** Room for the trucks between the refinery and its crystals. */
const APRON_TILES = 6;

/** Top left tile and size, grown by so many tiles on every side. */
const rectOf = ({ tx, ty }, { width = 1, height = 1 }, grow = 0) => ({ x0: tx - grow, y0: ty - grow, x1: tx + width + grow, y1: ty + height + grow });
const overlap = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
/** As PowerNetwork.js sees a building. */
const shapeOf = ({ x, y }, { width = 1, height = 1 }, tileSize) => ({ x, y, halfWidth: (width * tileSize) / 2, halfHeight: (height * tileSize) / 2 });

/** The side of the refinery that looks at the crystals, where the trucks drive up. */
function apronOf(refinery, def, field) {
    const rect = rectOf(refinery, def);
    const [dx, dy] = [field.x - refinery.x, field.y - refinery.y];
    if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? { ...rect, x1: rect.x0, x0: rect.x0 - APRON_TILES } : { ...rect, x0: rect.x1, x1: rect.x1 + APRON_TILES };
    return dy < 0 ? { ...rect, y1: rect.y0, y0: rect.y0 - APRON_TILES } : { ...rect, y0: rect.y1, y1: rect.y1 + APRON_TILES };
}

/**
 * The best of `plants` that reaches the refinery's place and a good place for the factory, or null.
 * `plants` and `factories` are places `{ tx, ty, x, y, score }`, the lower the score the better; x and y are their middle in pixels.
 * `refinery` is such a place too; `field` is the middle of its crystals.
 */
export function chooseFirstPlant({ plants, factories, refinery, field, plantDef, refineryDef, factoryDef, tileSize }) {
    const reach = plantDef.powerRange * tileSize;
    const lights = (plant, place, def) => distanceToBuilding(plant.x, plant.y, shapeOf(place, def, tileSize)) <= reach;
    const kept = [rectOf(refinery, refineryDef, STREET_TILES), apronOf(refinery, refineryDef, field)];
    const isFree = (place, def) => !kept.some((rect) => overlap(rect, rectOf(place, def)));
    const roomy = factories.filter((place) => isFree(place, factoryDef)).sort((a, b) => a.score - b.score).slice(0, FACTORY_PLACES);
    let best = null;
    for (const plant of plants) {
        if (!isFree(plant, plantDef)) continue;
        const factory = roomy.find((place) => lights(plant, place, factoryDef) && !overlap(rectOf(place, factoryDef, STREET_TILES), rectOf(plant, plantDef)));
        const cost = plant.score + (lights(plant, refinery, refineryDef) ? 0 : DARK_COST) + (factory ? factory.score - roomy[0].score : DARK_COST);
        if (!best || cost < best.cost) best = { ...plant, cost };
    }
    return best;
}
