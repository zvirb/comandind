/**
 * How a gate in a wall looks (B06, docs/gameplay/walls-and-gates.md): turned the way its wall runs, and as far open as it is.
 *
 * A gate with a sheet of its own has a row for each way and an `opening` animation. Until that is drawn, three pieces of
 * its wall stand in for it side by side, so that there is no gap at either end. A striped bar tells them from the wall,
 * and they fade while the gate is open.
 */
import * as PIXI from "pixi.js";
import { PIXI_COLORS } from "../theme/pixi.js";
import { wallShapeIndex, WALL_DIRECTIONS, WALL_SHAPES } from "../data/wallShapes.js";
import { AtlasSprite } from "./AtlasSprite.js";
import { buildingPicture } from "./effectLooks.js";
import { headingOfFacing } from "./atlasManifest.js";

const maskOf = (...ids) => WALL_DIRECTIONS.reduce((mask, { id }, i) => (ids.includes(id) ? mask | (1 << i) : mask), 0);
/** The plain piece of wall from west to east, and from north to south. */
const STRAIGHT = [wallShapeIndex(maskOf("E", "W")), wallShapeIndex(maskOf("N", "S"))];
/** How much of a stand-in shows while it is wide open. */
const OPEN_ALPHA = 0.12;
const TILES = 3;
/** The striped bar of a stand-in, in px of the map. */
const BAR = { thick: 6, stripe: 12, inset: 5 };

/** 1 for a gate in a wall from north to south, 0 for one from west to east. Its ground plan tells, which is saved. */
export const gateRow = ({ footprintWidth, footprintHeight }) => (footprintHeight > footprintWidth ? 1 : 0);

const hasOwnSheet = ({ spriteDef }) => Boolean(spriteDef.animations.opening);

function stripedBar(row, tileSize) {
    const bar = new PIXI.Graphics();
    const long = TILES * tileSize - 2 * BAR.inset;
    const part = (from, length, color, grow = 0) => {
        const [x, y, w, h] = [from - grow, -BAR.thick / 2 - grow, length + 2 * grow, BAR.thick + 2 * grow];
        bar.rect(...(row === 1 ? [y, x, h, w] : [x, y, w, h])).fill(color);
    };
    part(-long / 2, long, PIXI_COLORS["color-void"].color, 1);
    for (let at = 0; at < long; at += 2 * BAR.stripe) part(-long / 2 + at, Math.min(BAR.stripe, long - at), PIXI_COLORS["status-power-warn"].color);
    bar.eventMode = "none";
    return bar;
}

/** Put the other two pieces beside the sprite, which becomes the first of the three. */
function standIn(spriteComponent, row, tileSize) {
    const { sprite } = spriteComponent;
    const { spriteDef, frameTextures, displayScale } = sprite;
    const step = tileSize / displayScale;
    const place = (i) => (row === 1 ? [0, i * step] : [i * step, 0]);
    sprite.allowChildren = true;
    const others = Array.from({ length: TILES - 1 }, (_, i) => {
        const piece = new AtlasSprite(spriteDef, frameTextures, { teamColor: sprite.teamColor });
        piece.scale.set(1); // a child already has the scale of the first one
        piece.eventMode = "none";
        // The sprite stands in the middle of the gate, and its anchor moves its own picture to the first tile
        piece.position.set(...place(i));
        return sprite.addChild(piece);
    });
    sprite.addChild(stripedBar(row, tileSize)).scale.set(1 / displayScale);
    const { width, height } = sprite.texture.orig ?? sprite.texture;
    const [dx, dy] = place(1);
    const [x, y] = spriteDef.anchor;
    spriteComponent.anchor = { x: x + dx / width, y: y + dy / height };
    sprite.anchor.set(spriteComponent.anchor.x, spriteComponent.anchor.y);
    return others;
}

/** Show a gate as it is. Returns false for a picture that has no frames to pick from. */
export function showGate(spriteComponent, building, { constructionProgress, tileSize }) {
    const { sprite } = spriteComponent;
    if (!(sprite instanceof AtlasSprite)) return false;
    const row = gateRow(building);
    const stages = sprite.frameCount("build");
    const { animation, frame } = buildingPicture({
        constructing: building.constructing, constructionProgress, damageState: building.damageState, powered: true, working: false
    }, stages || undefined);
    const open = building.constructing ? 0 : building.gateOpen ?? 0;
    const turn = (piece, facing) => {
        piece.setFacingIndex(facing);
        return piece;
    };
    if (hasOwnSheet(sprite)) {
        turn(sprite, row);
        spriteComponent.heading = headingOfFacing(row, sprite.spriteDef.facings);
        if (open > 0) sprite.showFrame("opening", Math.round(open * (sprite.frameCount("opening") - 1)));
        else sprite.showFrame(sprite.frameCount(animation) > 0 ? animation : "idle", frame ?? 0);
        return true;
    }
    sprite.gatePieces ??= standIn(spriteComponent, row, tileSize);
    const isJoined = sprite.spriteDef.facings === WALL_SHAPES.length;
    if (isJoined) spriteComponent.heading = headingOfFacing(STRAIGHT[row], WALL_SHAPES.length);
    for (const piece of [sprite, ...sprite.gatePieces]) {
        if (isJoined) turn(piece, STRAIGHT[row]);
        piece.showFrame(piece.frameCount(animation) > 0 ? animation : "idle", frame ?? 0);
    }
    spriteComponent.alpha = 1 - (1 - OPEN_ALPHA) * open;
    return true;
}
