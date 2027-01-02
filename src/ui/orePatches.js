/**
 * The patches of ore below the ground as the player finds them (M54): an outline
 * and the solid icon of the material. Each material has a shape of its own, so
 * that nobody has to tell them apart by colour: a beam for steel, a coil for
 * copper, blocks for concrete.
 */

import { MobileMineComponent, isOilRigEntity } from "../ecs/economy/MobileMineSystem.js";
import { getPocketYieldPerMinute, getSeamAtTile, isFiniteStripMineSite } from "../map/stripMines.js";

export const ORE_COLORS = Object.freeze({ copper: 0xff8c42, steel: 0x7ec8f2, concrete: 0xcbd5e1 });
const DARK = 0x0b0d10;
/** What the ore is called on cards and hints. */
export const ORE_NAMES = Object.freeze({ copper: "Copper ore", steel: "Iron ore for steel", concrete: "Limestone for concrete" });

/** Shapes on a 24 x 24 grid: [x, y, width, height], or [x, y, radius, isHole]. */
const SHAPES = Object.freeze({
    steel: { rects: [[4, 4, 16, 4.5], [9.5, 8.5, 5, 7], [4, 15.5, 16, 4.5]], circles: [] },
    copper: { rects: [], circles: [[12, 12, 9, false], [12, 12, 3.6, true]] },
    concrete: { rects: [[2.5, 13, 9, 7], [12.5, 13, 9, 7], [7.5, 5, 9, 7]], circles: [] }
});

/** Draw the icon around (x, y). `pen` has `rect(x, y, w, h, color)` and `circle(x, y, r, color)`. */
function drawIcon(pen, resourceType, x, y, size) {
    const { rects, circles } = SHAPES[resourceType] ?? SHAPES.steel;
    const color = ORE_COLORS[resourceType] ?? ORE_COLORS.steel;
    const k = size / 24;
    pen.circle(x, y, size * 0.74, DARK);
    for (const [rx, ry, w, h] of rects) pen.rect(x + (rx - 12) * k, y + (ry - 12) * k, w * k, h * k, color);
    for (const [cx, cy, r, isHole] of circles) pen.circle(x + (cx - 12) * k, y + (cy - 12) * k, r * k, isHole ? DARK : color);
}

/** The icon on a PIXI.Graphics. */
export function drawOreIcon(g, resourceType, x, y, size = 24) {
    drawIcon({
        rect: (...args) => g.rect(...args.slice(0, 4)).fill({ color: args[4] }),
        circle: (cx, cy, r, color) => g.circle(cx, cy, r).fill({ color, alpha: color === DARK ? 0.85 : 1 })
    }, resourceType, x, y, size);
}

/** The icon on a 2D canvas, for the maps. */
export function drawOreMark(ctx, resourceType, x, y, size = 11) {
    const css = (color) => `#${color.toString(16).padStart(6, "0")}`;
    drawIcon({
        rect: (rx, ry, w, h, color) => { ctx.fillStyle = css(color); ctx.fillRect(rx, ry, w, h); },
        circle: (cx, cy, r, color) => { ctx.fillStyle = css(color); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); }
    }, resourceType, x, y, size);
}

/** The edges around `tiles` as lines [x1, y1, x2, y2] in tiles. */
export function outlineOf(tiles) {
    const inside = new Set(tiles.map(({ x, y }) => `${x},${y}`));
    const lines = [];
    for (const { x, y } of tiles) {
        if (!inside.has(`${x},${y - 1}`)) lines.push([x, y, x + 1, y]);
        if (!inside.has(`${x},${y + 1}`)) lines.push([x, y + 1, x + 1, y + 1]);
        if (!inside.has(`${x - 1},${y}`)) lines.push([x, y, x, y + 1]);
        if (!inside.has(`${x + 1},${y}`)) lines.push([x + 1, y, x + 1, y + 1]);
    }
    return lines;
}

/** The patches with a mine on them that the player can see, as "site:patch". */
function takenPatches(entities, isSeen) {
    const taken = new Set();
    for (const entity of entities) {
        const mine = entity?.active && !entity.destroyed ? entity.getComponent?.(MobileMineComponent) : null;
        if (mine?.unpacked && !isOilRigEntity(entity) && isSeen(entity)) taken.add(`${mine.stripMineId}:${mine.pocketId}`);
    }
    return taken;
}

/**
 * Every patch that the player knows of: one of its tiles has been in sight.
 *
 * @returns {Array<{id:string, siteId:string, pocketId:string, resourceType:string, x:number, y:number, seepTile:{x:number,y:number}, tiles:object[], isFree:boolean}>}
 */
export function knownPatches({ stripMines = [], entities = [], isSeen = () => true, isExplored = () => true }) {
    const taken = takenPatches(entities, isSeen);
    const patches = [];
    for (const site of stripMines || []) {
        const byPatch = new Map();
        for (const seam of site?.seamTiles || []) {
            if (!seam || (isFiniteStripMineSite(site, seam) && (seam.depleted || seam.amount <= 0))) continue;
            const pocketId = seam.pocketId ?? `${site.id}-default`;
            if (!byPatch.has(pocketId)) byPatch.set(pocketId, []);
            byPatch.get(pocketId).push(seam);
        }
        for (const [pocketId, tiles] of byPatch) {
            if (!tiles.some(({ x, y }) => isExplored(x, y))) continue;
            const { x, y, resourceType = site.resourceType } = tiles[Math.floor(tiles.length / 2)];
            const id = `${site.id}:${pocketId}`;
            patches.push({ id, siteId: site.id, pocketId, resourceType, x, y, seepTile: { x, y }, tiles, isFree: !taken.has(id) });
        }
    }
    return patches;
}

/** What pointing at a tile says about the ore below it, or "". */
export function patchHint({ stripMines, entities, tx, ty, isSeen = () => true, rules = undefined }) {
    const hit = getSeamAtTile(stripMines || [], tx, ty);
    if (!hit) return "";
    const { site, seam } = hit;
    const resourceType = seam.resourceType ?? site.resourceType;
    const perMinute = Math.round(getPocketYieldPerMinute(site, seam.pocketId, rules));
    const standard = rules?.digRate ?? 90;
    const richness = perMinute >= standard * 1.25 ? "rich" : perMinute <= standard * 0.75 ? "poor" : "average";
    const isEmpty = isFiniteStripMineSite(site, seam) && (seam.depleted || seam.amount <= 0);
    const state = isEmpty ? "dug out"
        : takenPatches(entities, isSeen).has(`${site.id}:${seam.pocketId}`) ? "taken by a mine" : "free for a mobile mine";
    const nature = site.recovery?.step > 0 ? " Nature is coming back here; a new mine would dig the pit out again." : "";
    return `${ORE_NAMES[resourceType] ?? resourceType}, deep below. ${isEmpty ? "" : `${richness[0].toUpperCase()}${richness.slice(1)}: ${perMinute} a minute. `}This patch is ${state}.${nature}`;
}
